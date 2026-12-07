# awsome

A Linux desktop app for exploring AWS network topology and planning architectures locally. Live scans use read-only AWS APIs.

[![12-second demo showing a planner template, canvas zoom, and PNG export](docs/assets/demo.webp)](docs/assets/demo.mp4?raw=true "Download the MP4")

## Install

Extract the `awsome-deb` artifact from a successful build and run `sudo apt install ./awsome_*.deb` in the extracted folder. [Desktop checks](https://github.com/basilk15/awsome/actions/workflows/desktop.yml)

## Use awsome

- **Live topology** scans up to 50 regions using a local AWS profile. Explore VPC, EC2, RDS instance, and load balancer inventory, trace relationships, and compare saved scans offline.
- **Planner** starts from scratch, a template, or a scan. Plans autosave locally. **File** exports editable JSON or the full diagram as SVG or high-resolution PNG.
- **Terraform** reviews proposed AWS changes and imports supported resources into a new local plan. Generate the JSON below and open it with **File → Import JSON**.

```bash
terraform plan -out=topology.tfplan
terraform show -json topology.tfplan > topology.json
```

<details>
<summary>AWS permissions for live scans</summary>

Use a profile from `~/.aws/config` or `~/.aws/credentials` with the following read actions.

- **EC2** · `DescribeRegions`, `DescribeVpcs`, `DescribeSubnets`, `DescribeInstances`, `DescribeSecurityGroups`, `DescribeInternetGateways`, `DescribeNatGateways`, `DescribeRouteTables`, `DescribeVpcEndpoints`, `DescribeVpcPeeringConnections`, `DescribeEgressOnlyInternetGateways`, `DescribeTransitGateways`, `DescribeTransitGatewayAttachments`, `DescribeTransitGatewayRouteTables`, `SearchTransitGatewayRoutes`.
- **RDS** · `DescribeDBInstances`.
- **Elastic Load Balancing v2** · `DescribeLoadBalancers`, `DescribeTargetGroups`, `DescribeListeners`, `DescribeRules`, `DescribeTargetHealth`.

</details>

## Develop

Use Node.js 22.12 or newer and stable Rust.

```bash
npm ci
npm start
npm test
```

Run `npm run build -- --publish never` to package a Debian installer under `release/`.

[MIT License](LICENSE)
