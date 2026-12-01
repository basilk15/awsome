use aws_config::{
    meta::credentials::CredentialsProviderChain, profile::ProfileFileCredentialsProvider,
    provider_config::ProviderConfig, BehaviorVersion, Region, SdkConfig,
};
use aws_sdk_ec2::{config::SharedCredentialsProvider, Client as Ec2Client};
use std::{collections::BTreeSet, env, fs, path::PathBuf};

fn aws_file(env_name: &str, fallback: &str) -> Option<PathBuf> {
    env::var_os(env_name)
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(|home| PathBuf::from(home).join(".aws").join(fallback)))
}

fn profile_names(text: &str, config_file: bool) -> Vec<String> {
    text.lines()
        .filter_map(|line| {
            let section = line.trim().strip_prefix('[')?.split(']').next()?.trim();
            let name = if config_file {
                if section == "default" {
                    "default"
                } else {
                    section.strip_prefix("profile ")?
                }
            } else {
                section
            };
            if name.is_empty() {
                None
            } else {
                Some(name.to_owned())
            }
        })
        .collect()
}

pub(crate) fn list_profiles() -> Vec<String> {
    let mut profiles = BTreeSet::from(["default".to_owned()]);
    for (env_name, fallback, config_file) in [
        ("AWS_CONFIG_FILE", "config", true),
        ("AWS_SHARED_CREDENTIALS_FILE", "credentials", false),
    ] {
        if let Some(path) = aws_file(env_name, fallback) {
            if let Ok(text) = fs::read_to_string(path) {
                profiles.extend(profile_names(&text, config_file));
            }
        }
    }
    profiles.into_iter().collect()
}

pub(crate) async fn load_aws_config(profile: &str, region: Option<Region>) -> SdkConfig {
    let profile = if profile.trim().is_empty() {
        "default"
    } else {
        profile.trim()
    };
    let mut loader = aws_config::defaults(BehaviorVersion::latest()).profile_name(profile);
    if let Some(region) = region {
        loader = loader.region(region);
    }
    let config = loader.load().await;
    let region = config
        .region()
        .cloned()
        .unwrap_or_else(|| Region::new("us-east-1"));
    let mut provider_config = ProviderConfig::without_region()
        .with_region(Some(region.clone()))
        .with_behavior_version(config.behavior_version())
        .with_use_fips(config.use_fips())
        .with_use_dual_stack(config.use_dual_stack());
    if let Some(retry_config) = config.retry_config() {
        provider_config = provider_config.with_retry_config(retry_config.clone());
    }
    if let Some(timeout_config) = config.timeout_config() {
        provider_config = provider_config.with_timeout_config(timeout_config.clone());
    }
    let profile_provider = ProfileFileCredentialsProvider::builder()
        .configure(&provider_config)
        .profile_name(profile)
        .build();
    // The SDK default chain tries ambient credentials before the selected profile.
    let credentials = match (profile, config.credentials_provider()) {
        ("default", Some(fallback)) => SharedCredentialsProvider::new(
            CredentialsProviderChain::first_try("Shared profile", profile_provider)
                .or_else("Default credential chain", fallback),
        ),
        _ => SharedCredentialsProvider::new(profile_provider),
    };
    config
        .into_builder()
        .region(region)
        .credentials_provider(credentials)
        .build()
}

pub(crate) async fn list_regions(profile: String) -> Result<Vec<String>, String> {
    let config = load_aws_config(&profile, None).await;
    let response = Ec2Client::new(&config)
        .describe_regions()
        .send()
        .await
        .map_err(|error| format!("Could not list enabled regions: {error}"))?;
    let mut regions: Vec<String> = response
        .regions()
        .iter()
        .filter_map(|region| region.region_name().map(str::to_owned))
        .collect();
    regions.sort();
    Ok(regions)
}

#[cfg(test)]
mod tests {
    use super::*;
    use aws_sdk_ec2::config::ProvideCredentials;
    use std::process::Command;

    #[test]
    fn reads_profile_sections_without_exposing_values() {
        assert_eq!(profile_names("[default]\nregion = us-east-1\n[profile team dev]\naws_access_key_id=secret\n[sso-session corp]", true), vec!["default", "team dev"]);
        assert_eq!(
            profile_names("[staging]\naws_secret_access_key=secret", false),
            vec!["staging"]
        );
    }

    #[tokio::test]
    async fn selected_profile_wins_over_ambient_credentials() {
        const CHILD: &str = "AWSOME_TEST_SELECTED_PROFILE_CHILD";
        if env::var_os(CHILD).is_some() {
            let scan_config = load_aws_config("selected", Some(Region::new("us-east-1"))).await;
            let lookup_config = load_aws_config("selected", None).await;
            for config in [scan_config, lookup_config] {
                let credentials = config
                    .credentials_provider()
                    .unwrap()
                    .provide_credentials()
                    .await
                    .unwrap();
                assert_eq!(credentials.access_key_id(), "SELECTEDTESTKEY");
            }

            let missing = load_aws_config("missing", Some(Region::new("us-east-1"))).await;
            assert!(missing
                .credentials_provider()
                .unwrap()
                .provide_credentials()
                .await
                .is_err());
            let default = load_aws_config("default", None).await;
            let credentials = default
                .credentials_provider()
                .unwrap()
                .provide_credentials()
                .await
                .unwrap();
            assert_eq!(credentials.access_key_id(), "AMBIENTTESTKEY");
            let credentials_file = env::var_os("AWS_SHARED_CREDENTIALS_FILE").unwrap();
            fs::write(
                credentials_file,
                "[default]\naws_access_key_id = DEFAULTTESTKEY\naws_secret_access_key = default-test-secret\n",
            ).unwrap();
            let default = load_aws_config("default", None).await;
            let credentials = default
                .credentials_provider()
                .unwrap()
                .provide_credentials()
                .await
                .unwrap();
            assert_eq!(credentials.access_key_id(), "DEFAULTTESTKEY");
            return;
        }

        // Use a subprocess so this fixture never changes the environment of other tests.
        let fixture = env::temp_dir().join(format!("awsome-profile-test-{}", std::process::id()));
        fs::create_dir(&fixture).unwrap();
        let config = fixture.join("config");
        let credentials = fixture.join("credentials");
        fs::write(&config, "[profile selected]\nregion = us-west-2\n").unwrap();
        fs::write(
            &credentials,
            "[selected]\naws_access_key_id = SELECTEDTESTKEY\naws_secret_access_key = selected-test-secret\n",
        )
        .unwrap();
        let output = Command::new(env::current_exe().unwrap())
            .args([
                "--exact",
                "sources::tests::selected_profile_wins_over_ambient_credentials",
            ])
            .env_clear()
            .env(CHILD, "1")
            .env("AWS_CONFIG_FILE", &config)
            .env("AWS_SHARED_CREDENTIALS_FILE", &credentials)
            .env("AWS_ACCESS_KEY_ID", "AMBIENTTESTKEY")
            .env("AWS_SECRET_ACCESS_KEY", "ambient-test-secret")
            .env("AWS_EC2_METADATA_DISABLED", "true")
            .output()
            .unwrap();
        fs::remove_dir_all(fixture).unwrap();
        assert!(
            output.status.success(),
            "{}\n{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
    }
}
