import ec2Icon from 'aws-icons/icons/architecture-service/AmazonEC2.svg';
import lambdaIcon from 'aws-icons/icons/architecture-service/AWSLambda.svg';
import ecsIcon from 'aws-icons/icons/architecture-service/AmazonElasticContainerService.svg';
import eksIcon from 'aws-icons/icons/architecture-service/AmazonElasticKubernetesService.svg';
import fargateIcon from 'aws-icons/icons/architecture-service/AWSFargate.svg';
import beanstalkIcon from 'aws-icons/icons/architecture-service/AWSElasticBeanstalk.svg';
import batchIcon from 'aws-icons/icons/architecture-service/AWSBatch.svg';
import s3Icon from 'aws-icons/icons/architecture-service/AmazonSimpleStorageService.svg';
import ebsIcon from 'aws-icons/icons/architecture-service/AmazonElasticBlockStore.svg';
import efsIcon from 'aws-svg-icons/lib/Architecture-Service-Icons_07302021/Arch_Storage/32/Arch_Amazon-Elastic-File-System_32.svg';
import fsxIcon from 'aws-icons/icons/architecture-service/AmazonFSx.svg';
import gatewayIcon from 'aws-icons/icons/architecture-service/AWSStorageGateway.svg';
import rdsIcon from 'aws-icons/icons/architecture-service/AmazonRDS.svg';
import auroraIcon from 'aws-icons/icons/architecture-service/AmazonAurora.svg';
import dynamodbIcon from 'aws-icons/icons/architecture-service/AmazonDynamoDB.svg';
import elasticacheIcon from 'aws-icons/icons/architecture-service/AmazonElastiCache.svg';
import redshiftIcon from 'aws-icons/icons/architecture-service/AmazonRedshift.svg';
import neptuneIcon from 'aws-icons/icons/architecture-service/AmazonNeptune.svg';
import vpcIcon from 'aws-icons/icons/architecture-service/AmazonVirtualPrivateCloud.svg';
import elbIcon from 'aws-icons/icons/architecture-service/ElasticLoadBalancing.svg';
import cloudfrontIcon from 'aws-icons/icons/architecture-service/AmazonCloudFront.svg';
import route53Icon from 'aws-icons/icons/architecture-service/AmazonRoute53.svg';
import apiIcon from 'aws-icons/icons/architecture-service/AmazonAPIGateway.svg';
import transitIcon from 'aws-icons/icons/architecture-service/AWSTransitGateway.svg';
import iamIcon from 'aws-icons/icons/architecture-service/AWSIdentityandAccessManagement.svg';
import kmsIcon from 'aws-icons/icons/architecture-service/AWSKeyManagementService.svg';
import wafIcon from 'aws-icons/icons/architecture-service/AWSWAF.svg';
import secretsIcon from 'aws-icons/icons/architecture-service/AWSSecretsManager.svg';
import cognitoIcon from 'aws-icons/icons/architecture-service/AmazonCognito.svg';
import sqsIcon from 'aws-icons/icons/architecture-service/AmazonSimpleQueueService.svg';
import snsIcon from 'aws-icons/icons/architecture-service/AmazonSimpleNotificationService.svg';
import eventbridgeIcon from 'aws-icons/icons/architecture-service/AmazonEventBridge.svg';
import stepfunctionsIcon from 'aws-icons/icons/architecture-service/AWSStepFunctions.svg';
import athenaIcon from 'aws-icons/icons/architecture-service/AmazonAthena.svg';
import glueIcon from 'aws-icons/icons/architecture-service/AWSGlue.svg';
import kinesisIcon from 'aws-icons/icons/architecture-service/AmazonKinesis.svg';
import opensearchIcon from 'aws-icons/icons/architecture-service/AmazonOpenSearchService.svg';
import quicksightIcon from 'aws-svg-icons/lib/Architecture-Service-Icons_07302021/Arch_Analytics/Arch_32/Arch_Amazon-QuickSight_32.svg';
import cloudwatchIcon from 'aws-icons/icons/architecture-service/AmazonCloudWatch.svg';
import cloudformationIcon from 'aws-icons/icons/architecture-service/AWSCloudFormation.svg';
import cloudtrailIcon from 'aws-icons/icons/architecture-service/AWSCloudTrail.svg';
import ssmIcon from 'aws-icons/icons/architecture-service/AWSSystemsManager.svg';
import bedrockIcon from 'aws-icons/icons/architecture-service/AmazonBedrock.svg';
import sagemakerIcon from 'aws-icons/icons/architecture-service/AmazonSageMakerAI.svg';
import rekognitionIcon from 'aws-icons/icons/architecture-service/AmazonRekognition.svg';
import internetGatewayIcon from 'aws-icons/icons/resource/AmazonVPCInternetGateway.svg';
import natGatewayIcon from 'aws-icons/icons/resource/AmazonVPCNATGateway.svg';
import vpcEndpointIcon from 'aws-icons/icons/resource/AmazonVPCEndpoints.svg';
import vpcPeeringIcon from 'aws-icons/icons/resource/AmazonVPCPeeringConnection.svg';
import transitGatewayAttachmentIcon from 'aws-icons/icons/resource/AWSTransitGatewayAttachment.svg';
import applicationLoadBalancerIcon from 'aws-icons/icons/resource/ElasticLoadBalancingApplicationLoadBalancer.svg';
import networkLoadBalancerIcon from 'aws-icons/icons/resource/ElasticLoadBalancingNetworkLoadBalancer.svg';

export const PLANNING_ICON_PATHS = {
  ec2: ec2Icon, lambda: lambdaIcon, ecs: ecsIcon, eks: eksIcon, fargate: fargateIcon, beanstalk: beanstalkIcon, batch: batchIcon,
  s3: s3Icon, ebs: ebsIcon, efs: efsIcon, fsx: fsxIcon, gateway: gatewayIcon,
  rds: rdsIcon, aurora: auroraIcon, dynamodb: dynamodbIcon, elasticache: elasticacheIcon, redshift: redshiftIcon, neptune: neptuneIcon,
  vpc: vpcIcon, subnet: vpcIcon, igw: internetGatewayIcon, nat: natGatewayIcon, route_table: vpcIcon, vpc_endpoint: vpcEndpointIcon, vpc_peering: vpcPeeringIcon, egress_only_igw: vpcIcon, transit_gateway: transitIcon, transit_gateway_attachment: transitGatewayAttachmentIcon, transit_gateway_route_table: transitIcon, alb: applicationLoadBalancerIcon, nlb: networkLoadBalancerIcon, listener: elbIcon, listener_rule: elbIcon, target_group: elbIcon, target_ec2: ec2Icon, target_ip: elbIcon, target_lambda: lambdaIcon, target_alb: applicationLoadBalancerIcon, elb: elbIcon, cloudfront: cloudfrontIcon, route53: route53Icon, api: apiIcon, transit: transitIcon,
  sg: vpcIcon, iam: iamIcon, kms: kmsIcon, waf: wafIcon, secrets: secretsIcon, cognito: cognitoIcon,
  sqs: sqsIcon, sns: snsIcon, eventbridge: eventbridgeIcon, stepfunctions: stepfunctionsIcon,
  athena: athenaIcon, glue: glueIcon, kinesis: kinesisIcon, opensearch: opensearchIcon, quicksight: quicksightIcon,
  cloudwatch: cloudwatchIcon, cloudformation: cloudformationIcon, cloudtrail: cloudtrailIcon, ssm: ssmIcon,
  bedrock: bedrockIcon, sagemaker: sagemakerIcon, rekognition: rekognitionIcon
};

// Only use bundled images. Files dragged into the planner never control a URL.
export async function embeddedServiceIcons(nodes) {
  const keys = new Set(nodes.map(node => node.serviceKey));
  const icons = new Map();
  await Promise.all([...keys].map(async key => {
    if (!Object.hasOwn(PLANNING_ICON_PATHS, key)) return;
    const src = PLANNING_ICON_PATHS[key];
    if (src.startsWith('data:')) {
      icons.set(key, src);
      return;
    }
    try {
      const response = await fetch(src);
      if (!response.ok) return;
      const bytes = new Uint8Array(await response.arrayBuffer());
      icons.set(key, 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...bytes)));
    } catch {
      // The vector export falls back to the service color and its visible name.
    }
  }));
  return icons;
}
