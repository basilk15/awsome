import CanvasTools, { LayoutMenu } from './CanvasTools.jsx';
import { arrangeGraph } from './graphLayout.mjs';
import CommandPalette from './CommandPalette.jsx';
import Popover from './Popover.jsx';
import Icon from './Icon.jsx';
import PlanOverview from './PlanOverview.jsx';
import TopologyAnalysis from './TopologyAnalysis.jsx';
import CapturedResourceProperties from './CapturedResourceProperties.jsx';
import ResourceInventory from './ResourceInventory.jsx';
import TerraformPlanReview from './planning/TerraformPlanReview.jsx';
import { connectionCounts, inventoryResourceId, relationshipCsv, resourceInventoryCsv, resourceInventoryRows } from './resourceInventory.mjs';
import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildSnapshotComparison, formatSavedScanTime, savedScanComparisonIssue, savedScanPickerResults, updateSavedScanList } from './liveSnapshots.mjs';
import SnapshotComparison from './SnapshotComparison.jsx';
import ArchitectureComparison from './planning/ArchitectureComparison.jsx';
import ArchitectureTemplates from './planning/ArchitectureTemplates.jsx';
import { graphRegions, liveNodeRegion, normaliseScanRegions, sameScanSource } from './liveRegions.mjs';
import styles from '../styles/Home.module.css';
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
import TopologyOverview from './TopologyOverview.jsx';
import { examples, sampleTopology } from './sampleTopology.mjs';
import { neighborhoodIds } from './topologyAnalysis.mjs';
import { topologyCard } from './topologyCard.mjs';
import { topologyPng } from './topologyPng.mjs';
const logo = import.meta.env.BASE_URL + 'assets/awsome.svg';
import { canShowLiveEdgeLabel, getKeyboardZoomDirection, getLiveCanvasAutoPanDelta, getLiveEdgeDisplayLabel, getWheelZoomFactor, getZoomedCanvasViewport } from './liveCanvas.mjs';
import { filterLiveTopologyGraph, getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import {
  MAX_PLANNING_CONNECTION_LABEL_LENGTH,
  updatePlanningConnectionLabel
} from './planning/connectionLabels.mjs';
import {
  createPlanningSvgArtifact,
  downloadPlanningSvgArtifact
} from './planning/canvasExport.mjs';
import {
  changePlanningNodeService,
  DEFAULT_PLANNING_ZOOM,
  hasPlanningWork,
  isSourceLinkedPlanningNode,
  MAX_PLANNING_EDGES,
  MAX_PLANNING_NODE_NAME_LENGTH,
  MAX_PLANNING_NODES,
  MAX_PLANNING_ZOOM,
  normalizePlanningDocument,
  MIN_PLANNING_ZOOM
} from './planningDocument.mjs';
import usePlanningDocument from './usePlanningDocument';
import { getArchitecturePickerRows } from './planning/architecturePicker.mjs';
import { findPlanningNodes, findServicePlacement, fitPlanningNodes, panToPlanningNode, panToRevealPlanningNode } from './planning/navigation.mjs';
import { buildPlanningTemplateGraph } from './planning/templates.mjs';
import {
  convertLiveTopologyToPlan,
  DEFAULT_NODE_HEIGHT as DEFAULT_PLANNING_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH as DEFAULT_PLANNING_NODE_WIDTH,
  mergePlanningGraphs,
  PLANNING_CANVAS_SIZE
} from './planning/liveTopology.mjs';

const SERVICE_MAP = {
  vpc: { heading: 'VPC', fallbackColor: '#8157e8' },
  subnet: { heading: 'Subnet', fallbackColor: '#0ca891' },
  ec2: { heading: 'EC2 Instance', fallbackColor: '#f28b25' },
  rds: { heading: 'RDS Instance', fallbackColor: '#387cf3' },
  sg: { heading: 'Security Group', fallbackColor: '#e95378' },
  igw: { heading: 'Internet Gateway', fallbackColor: '#2f855a' },
  nat: { heading: 'NAT Gateway', fallbackColor: '#0f9f9a' },
  route_table: { heading: 'Route Table', fallbackColor: '#475569' },
  vpc_endpoint: { heading: 'VPC Endpoint', fallbackColor: '#2563eb' },
  vpc_peering: { heading: 'VPC Peering Connection', fallbackColor: '#0284c7' },
  egress_only_igw: { heading: 'Egress-only Internet Gateway', fallbackColor: '#0f766e' },
  transit_gateway: { heading: 'Transit Gateway', fallbackColor: '#7c3aed' },
  transit_gateway_attachment: { heading: 'Transit Gateway Attachment', fallbackColor: '#a855f7' },
  transit_gateway_route_table: { heading: 'Transit Gateway Route Table', fallbackColor: '#6d28d9' },
  alb: { heading: 'Application Load Balancer', fallbackColor: '#5d63dc' },
  nlb: { heading: 'Network Load Balancer', fallbackColor: '#5b5fc7' },
  listener: { heading: 'Load Balancer Listener', fallbackColor: '#4f46e5' },
  listener_rule: { heading: 'Listener Rule', fallbackColor: '#6366f1' },
  target_group: { heading: 'Load Balancer Target Group', fallbackColor: '#7c3aed' },
  target_ec2: { heading: 'Registered EC2 Target', fallbackColor: '#ec7211' },
  target_ip: { heading: 'Registered IP Target', fallbackColor: '#0f766e' },
  target_lambda: { heading: 'Registered Lambda Target', fallbackColor: '#ff9900' },
  target_alb: { heading: 'Registered ALB Target', fallbackColor: '#8c4fff' }
};

export const PLANNING_SERVICES = [
  ['Compute', 'Amazon EC2', 'ec2', '#ec7211'], ['Compute', 'AWS Lambda', 'lambda', '#ff9900'], ['Compute', 'Amazon ECS', 'ecs', '#d86613'], ['Compute', 'Amazon EKS', 'eks', '#326ce5'], ['Compute', 'AWS Fargate', 'fargate', '#ec7211'], ['Compute', 'Elastic Beanstalk', 'beanstalk', '#3f8624'], ['Compute', 'AWS Batch', 'batch', '#ec7211'],
  ['Storage', 'Amazon S3', 's3', '#569a31'], ['Storage', 'Amazon EBS', 'ebs', '#e7157b'], ['Storage', 'Amazon EFS', 'efs', '#8c4fff'], ['Storage', 'Amazon FSx', 'fsx', '#df3312'], ['Storage', 'Storage Gateway', 'gateway', '#569a31'],
  ['Database', 'Amazon RDS', 'rds', '#3b48cc'], ['Database', 'Amazon Aurora', 'aurora', '#3b48cc'], ['Database', 'Amazon DynamoDB', 'dynamodb', '#4053d6'], ['Database', 'Amazon ElastiCache', 'elasticache', '#c925d1'], ['Database', 'Amazon Redshift', 'redshift', '#8b3eb8'], ['Database', 'Amazon Neptune', 'neptune', '#00a1c9'],
  ['Networking', 'Amazon VPC', 'vpc', '#7b3fe4'], ['Networking', 'VPC Subnet', 'subnet', '#8f67d8'], ['Networking', 'Internet Gateway', 'igw', '#2f855a'], ['Networking', 'NAT Gateway', 'nat', '#0f9f9a'], ['Networking', 'Route Table', 'route_table', '#475569'], ['Networking', 'VPC Endpoint', 'vpc_endpoint', '#2563eb'], ['Networking', 'VPC Peering Connection', 'vpc_peering', '#0284c7'], ['Networking', 'Egress-only Internet Gateway', 'egress_only_igw', '#0f766e'], ['Networking', 'Transit Gateway Attachment', 'transit_gateway_attachment', '#a855f7'], ['Networking', 'Transit Gateway Route Table', 'transit_gateway_route_table', '#6d28d9'], ['Networking', 'Application Load Balancer', 'alb', '#8c4fff'], ['Networking', 'Network Load Balancer', 'nlb', '#5b5fc7'], ['Networking', 'Load Balancer Listener', 'listener', '#4f46e5'], ['Networking', 'Listener Rule', 'listener_rule', '#6366f1'], ['Networking', 'Load Balancer Target Group', 'target_group', '#7c3aed'], ['Networking', 'Registered IP Target', 'target_ip', '#0f766e'], ['Networking', 'Registered ALB Target', 'target_alb', '#8c4fff'], ['Networking', 'Elastic Load Balancing', 'elb', '#8c4fff'], ['Networking', 'Amazon CloudFront', 'cloudfront', '#8c4fff'], ['Networking', 'Amazon Route 53', 'route53', '#8c4fff'], ['Networking', 'Amazon API Gateway', 'api', '#8c4fff'], ['Networking', 'AWS Transit Gateway', 'transit', '#8c4fff'],
  ['Compute', 'Registered EC2 Target', 'target_ec2', '#ec7211'], ['Compute', 'Registered Lambda Target', 'target_lambda', '#ff9900'],
  ['Security', 'Security Group', 'sg', '#64748b'], ['Security', 'AWS IAM', 'iam', '#dd344c'], ['Security', 'AWS KMS', 'kms', '#dd344c'], ['Security', 'AWS WAF', 'waf', '#dd344c'], ['Security', 'AWS Secrets Manager', 'secrets', '#dd344c'], ['Security', 'Amazon Cognito', 'cognito', '#dd344c'],
  ['Integration', 'Amazon SQS', 'sqs', '#e7157b'], ['Integration', 'Amazon SNS', 'sns', '#e7157b'], ['Integration', 'Amazon EventBridge', 'eventbridge', '#e7157b'], ['Integration', 'AWS Step Functions', 'stepfunctions', '#e7157b'],
  ['Analytics', 'Amazon Athena', 'athena', '#2ca6ad'], ['Analytics', 'AWS Glue', 'glue', '#2ca6ad'], ['Analytics', 'Amazon Kinesis', 'kinesis', '#2ca6ad'], ['Analytics', 'Amazon OpenSearch', 'opensearch', '#2ca6ad'], ['Analytics', 'Amazon QuickSight', 'quicksight', '#2ca6ad'],
  ['Management', 'Amazon CloudWatch', 'cloudwatch', '#e7157b'], ['Management', 'AWS CloudFormation', 'cloudformation', '#e7157b'], ['Management', 'AWS CloudTrail', 'cloudtrail', '#e7157b'], ['Management', 'AWS Systems Manager', 'ssm', '#e7157b'],
  ['AI / ML', 'Amazon Bedrock', 'bedrock', '#01a88d'], ['AI / ML', 'Amazon SageMaker', 'sagemaker', '#01a88d'], ['AI / ML', 'Amazon Rekognition', 'rekognition', '#01a88d']
].map(([category, name, key, color]) => ({ category, name, key, color }));

const PLANNING_ICON_PATHS = {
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

const PLANNING_SERVICE_DETAILS = {
  ec2: ['Resizable virtual servers for applications and workloads.', 'Run web apps, APIs, batch jobs, or self-managed software.'],
  lambda: ['Serverless compute that runs code in response to events.', 'Process uploads, run scheduled jobs, and build event-driven APIs.'],
  ecs: ['Managed container orchestration for Docker workloads.', 'Deploy containerized web services and background workers.'],
  eks: ['Managed Kubernetes control plane on AWS.', 'Run Kubernetes applications with AWS networking and identity integration.'],
  fargate: ['Serverless compute capacity for containers.', 'Run containers without managing EC2 hosts or cluster capacity.'],
  beanstalk: ['Platform service for deploying web applications.', 'Launch web apps quickly with managed scaling, load balancing, and health checks.'],
  batch: ['Managed scheduling and execution for batch workloads.', 'Run large-scale ETL, simulations, and queue-driven processing.'],
  s3: ['Highly durable object storage for files and data.', 'Store uploads, static websites, backups, data lakes, and media.'],
  ebs: ['Persistent block storage for EC2 instances.', 'Attach database volumes or durable disks to virtual servers.'],
  efs: ['Elastic shared file storage for Linux workloads.', 'Share files across EC2, containers, and serverless workloads.'],
  fsx: ['Managed high-performance file systems.', 'Run Windows, Lustre, NetApp, or OpenZFS file workloads.'],
  gateway: ['Hybrid storage bridge between on-premises systems and AWS.', 'Extend local backup, file, and tape workflows into AWS storage.'],
  rds: ['Managed relational databases with automated operations.', 'Host application databases with backups, patching, and high availability.'],
  aurora: ['Cloud-native relational database compatible with MySQL and PostgreSQL.', 'Run high-throughput transactional applications with managed scaling.'],
  dynamodb: ['Serverless NoSQL key-value and document database.', 'Serve low-latency application state, sessions, catalogs, and events.'],
  elasticache: ['In-memory cache and data store service.', 'Cache database reads, manage sessions, and power real-time features.'],
  redshift: ['Managed cloud data warehouse.', 'Analyze large business datasets with SQL and BI tools.'],
  neptune: ['Managed graph database service.', 'Model relationships for fraud detection, recommendations, and knowledge graphs.'],
  vpc: ['Isolated virtual network for AWS resources.', 'Define subnets, routing, security boundaries, and private connectivity.'],
  subnet: ['A segmented IP range inside an Amazon VPC.', 'Place workloads in public or private network zones and availability zones.'],
  igw: ['A gateway that connects a VPC to the public internet.', 'Provide internet routing for resources in public subnets.'],
  nat: ['A managed gateway for outbound internet access from private subnets.', 'Let private workloads reach external services without accepting inbound internet traffic.'],
  route_table: ['A collection of routing rules applied to VPC subnets.', 'Direct network traffic toward gateways, appliances, and other destinations.'],
  vpc_endpoint: ['Private connectivity from a VPC to supported AWS and endpoint services.', 'Keep service traffic on the AWS network instead of traversing the public internet.'],
  vpc_peering: ['A private network connection between two VPCs.', 'Exchange routes between the requester and accepter VPCs.'],
  egress_only_igw: ['IPv6-only outbound internet connectivity for a VPC.', 'Allow outbound IPv6 traffic without permitting unsolicited inbound connections.'],
  transit_gateway: ['A regional network hub that connects VPCs and hybrid networks.', 'Centralize routing across many attached networks.'],
  transit_gateway_attachment: ['The connection from a transit gateway to a VPC or other network.', 'Carries traffic between the transit gateway and its attached resource.'],
  transit_gateway_route_table: ['Routing rules for a transit gateway.', 'Choose the attachment that receives traffic for each destination.'],
  alb: ['Layer 7 load balancing for HTTP and HTTPS applications.', 'Route application requests across healthy services using host and path rules.'],
  nlb: ['High-performance Layer 4 load balancing for TCP, UDP, and TLS.', 'Distribute low-latency network traffic across healthy targets.'],
  listener: ['An entry point on a load balancer with a protocol and port.', 'Accept connections and evaluate its routing rules.'],
  listener_rule: ['A condition and action evaluated by a load balancer listener.', 'Forward, redirect, or respond to matching traffic.'],
  target_group: ['A set of registered targets behind an Elastic Load Balancer.', 'Apply a routing and health-check policy to a workload.'],
  target_ec2: ['An EC2 instance registered with a load-balancer target group.', 'Receive traffic on the configured target port.'],
  target_ip: ['An IP address registered with a load-balancer target group.', 'Route traffic to private IP workloads such as containers or on-premises targets.'],
  target_lambda: ['A Lambda function registered with an Application Load Balancer target group.', 'Invoke serverless code from HTTP(S) requests.'],
  target_alb: ['An Application Load Balancer registered with an NLB target group.', 'Chain a Network Load Balancer to an Application Load Balancer.'],
  elb: ['Managed load balancers for distributing application traffic.', 'Route requests across healthy instances, containers, or IP targets.'],
  cloudfront: ['Global content delivery network.', 'Accelerate websites, APIs, video, and downloads at edge locations.'],
  route53: ['Scalable DNS and traffic routing service.', 'Manage domains, health checks, and failover or latency-based routing.'],
  api: ['Managed service for publishing and securing APIs.', 'Expose REST, HTTP, and WebSocket APIs to clients and partners.'],
  transit: ['Central hub for VPC and on-premises network connectivity.', 'Connect many VPCs and hybrid networks through a shared routing layer.'],
  iam: ['Identity and access management for AWS resources.', 'Control who can sign in and what people or workloads can do.'],
  sg: ['Stateful virtual firewall for AWS resources.', 'Control allowed inbound and outbound traffic for workloads and databases.'],
  kms: ['Managed service for creating and controlling encryption keys.', 'Encrypt application data, secrets, disks, databases, and S3 objects.'],
  waf: ['Web application firewall for HTTP(S) traffic.', 'Block malicious requests and protect public websites and APIs.'],
  secrets: ['Managed storage and rotation for sensitive values.', 'Keep database credentials, API keys, and tokens out of code.'],
  cognito: ['Managed authentication and user identity service.', 'Add sign-up, sign-in, MFA, and federation to customer-facing apps.'],
  sqs: ['Durable managed message queues.', 'Decouple services and absorb bursts in asynchronous workloads.'],
  sns: ['Managed publish-subscribe notifications.', 'Fan out events to queues, functions, email, SMS, and HTTPS endpoints.'],
  eventbridge: ['Serverless event bus for AWS and SaaS events.', 'Connect application events to downstream workflows and services.'],
  stepfunctions: ['Visual workflow orchestration service.', 'Coordinate multi-step processes, retries, approvals, and long-running jobs.'],
  athena: ['Serverless SQL queries directly over data in S3.', 'Explore logs and data-lake files without provisioning a database.'],
  glue: ['Serverless data integration and ETL service.', 'Prepare, catalog, and transform data for analytics and ML.'],
  kinesis: ['Managed streaming data platform.', 'Ingest and process events, clickstreams, telemetry, and logs in real time.'],
  opensearch: ['Managed search and analytics engine.', 'Power full-text search, log analytics, and observability dashboards.'],
  quicksight: ['Cloud business intelligence and dashboard service.', 'Share interactive analytics dashboards with business users.'],
  cloudwatch: ['Monitoring, logs, metrics, alarms, and dashboards.', 'Observe applications, trigger alerts, and troubleshoot production systems.'],
  cloudformation: ['Infrastructure as code for AWS resources.', 'Create repeatable environments from version-controlled templates.'],
  cloudtrail: ['Audit trail of AWS API activity and account events.', 'Investigate changes, support compliance, and monitor account actions.'],
  ssm: ['Operational management tools for AWS and hybrid resources.', 'Patch servers, manage parameters, run commands, and automate operations.'],
  bedrock: ['Managed foundation models and generative AI capabilities.', 'Build AI assistants, content generation, and retrieval-augmented applications.'],
  sagemaker: ['Managed platform for building and deploying machine learning.', 'Train models, run notebooks, and host inference endpoints.'],
  rekognition: ['AI service for image and video analysis.', 'Detect labels, text, faces, and unsafe content in media workflows.']
};

const MIN_PLANNING_NODE_WIDTH = 126;
const MIN_PLANNING_NODE_HEIGHT = 68;

function getPlanningNodeVisualStyle(node) {
  const widthRatio = (node.width || DEFAULT_PLANNING_NODE_WIDTH) / DEFAULT_PLANNING_NODE_WIDTH;
  const heightRatio = (node.height || DEFAULT_PLANNING_NODE_HEIGHT) / DEFAULT_PLANNING_NODE_HEIGHT;
  const scale = Math.min(2.2, Math.max(0.85, Math.sqrt(widthRatio * heightRatio)));
  const fontSize = Math.round(14 * scale * 10) / 10;
  const padding = Math.round(9 * Math.min(scale, 1.55));
  const contentHeight = (node.height || DEFAULT_PLANNING_NODE_HEIGHT) - 2 * padding - 3;
  return {
    '--node-icon-size': `${Math.round(42 * scale)}px`,
    '--node-icon-image-size': `${Math.round(32 * scale)}px`,
    '--node-icon-radius': `${Math.round(8 * scale)}px`,
    '--node-label-size': `${fontSize}px`,
    '--node-label-lines': Math.max(1, Math.floor(contentHeight / (fontSize * 1.3))),
    '--node-content-gap': `${Math.round(7 * scale)}px`,
    '--node-content-padding': `${padding}px`
  };
}

const EDGE_TEXT_BY_RELATION = {
  'vpc->subnet': 'Subnet belongs to VPC',
  'vpc->sg': 'Security group belongs to VPC',
  'subnet->ec2': 'EC2 hosted in Subnet',
  'ec2->sg': 'Security Group attached to EC2',
  'subnet->rds': 'RDS associated with Subnet Group',
  'rds->sg': 'Security Group attached to RDS',
  'vpc->igw': 'Internet Gateway attached to VPC',
  'vpc->nat': 'NAT Gateway belongs to VPC',
  'subnet->nat': 'NAT Gateway placed in Subnet',
  'vpc->route_table': 'Route Table belongs to VPC',
  'route_table->subnet': 'Route Table applies to Subnet',
  'route_table->igw': 'Route sends traffic to Internet Gateway',
  'route_table->nat': 'Route sends traffic to NAT Gateway',
  'route_table->ec2': 'Route sends traffic to EC2 instance',
  'route_table->vpc_endpoint': 'Route sends traffic to VPC Endpoint',
  'route_table->vpc_peering': 'Route sends traffic to VPC Peering Connection',
  'route_table->egress_only_igw': 'Route sends IPv6 traffic to Egress-only Internet Gateway',
  'route_table->transit_gateway': 'Route sends traffic to Transit Gateway',
  'vpc->vpc_endpoint': 'VPC contains Endpoint',
  'vpc->vpc_peering': 'VPC requests Peering Connection',
  'vpc_peering->vpc': 'Peering Connection accepted by VPC',
  'vpc->egress_only_igw': 'Egress-only Internet Gateway attached to VPC',
  'transit_gateway->transit_gateway_attachment': 'Transit Gateway has Attachment',
  'transit_gateway_attachment->vpc': 'Attachment connects VPC',
  'transit_gateway->transit_gateway_route_table': 'Transit Gateway contains Route Table',
  'transit_gateway_route_table->transit_gateway_attachment': 'Transit Route sends traffic to Attachment',
  'vpc->alb': 'Application Load Balancer belongs to VPC',
  'vpc->nlb': 'Network Load Balancer belongs to VPC',
  'subnet->alb': 'Subnet serves Application Load Balancer',
  'subnet->nlb': 'Subnet serves Network Load Balancer',
  'alb->sg': 'Security Group attached to Application Load Balancer',
  'nlb->sg': 'Security Group attached to Network Load Balancer',
  'vpc->target_group': 'Load Balancer Target Group belongs to VPC',
  'alb->listener': 'Application Load Balancer has Listener',
  'nlb->listener': 'Network Load Balancer has Listener',
  'listener->listener_rule': 'Listener evaluates Rule',
  'listener_rule->target_group': 'Rule forwards to Target Group',
  'target_group->target_ec2': 'Target Group registers EC2 target',
  'target_group->target_ip': 'Target Group registers IP target',
  'target_group->target_lambda': 'Target Group registers Lambda target',
  'target_group->target_alb': 'Target Group registers Application Load Balancer target'
};

const LEGACY_EDGE_LABELS = new Set(['contains', 'belongs-to', 'hosts', 'secured-by']);

function shortenCanvasText(value, maxLength = 20) {
  const text = String(value || '');
  if (text.length <= maxLength) return text;
  if (/^[a-z][a-z0-9_-]*-[a-f0-9]{8,}$/i.test(text)) {
    return `${text.slice(0, maxLength - 6)}…${text.slice(-5)}`;
  }
  return `${text.slice(0, maxLength - 1)}…`;
}

function toDisplayNode(node, cards) {
  const nodeData = node && typeof node.data === 'object' ? node.data : {};
  const type = getLiveTopologyNodeType(nodeData);
  const rawId = inventoryResourceId(nodeData);
  const resourceName = (nodeData.label && String(nodeData.label)) || rawId || 'Unknown';
  return {
    ...node,
    data: {
      ...nodeData,
      type,
      icon: cards.get(type) || cards.get('unknown'),
      displayLabel: shortenCanvasText(resourceName, 16)
    }
  };
}

function toDisplayEdge(edge) {
  const edgeData = edge && typeof edge.data === 'object' ? edge.data : {};
  const relationKey = `${getLiveTopologyNodeType({ id: edgeData.source })}->${getLiveTopologyNodeType({ id: edgeData.target })}`;
  const relationLabel = EDGE_TEXT_BY_RELATION[relationKey];
  const fullLabel = LEGACY_EDGE_LABELS.has(edgeData.label)
    ? relationLabel || edgeData.label
    : edgeData.label || relationLabel || 'AWS relationship';
  return { ...edge, data: { ...edgeData, fullLabel, displayLabel: getLiveEdgeDisplayLabel(fullLabel), visibleLabel: '' } };
}

function ConnectedResources({ graph, rows, selectedId, onSelect }) {
  const [limit, setLimit] = useState(12);
  const connections = useMemo(() => {
    const byId = new Map(rows.map(row => [row.graphId, row]));
    return graph.edges.flatMap(edge => {
      const { source, target, id } = edge.data;
      if (source !== selectedId && target !== selectedId) return [];
      const outgoing = source === selectedId;
      const row = byId.get(outgoing ? target : source);
      return row ? [{ id, row, outgoing, label: toDisplayEdge(edge).data.fullLabel }] : [];
    }).sort((a, b) => a.row.name.localeCompare(b.row.name) || a.id.localeCompare(b.id));
  }, [graph, rows, selectedId]);
  return <section className={styles.relatedResources} aria-label="Visible connections">
    <h3>Visible connections <small>{connections.length}</small></h3>
    {connections.slice(0, limit).map(({ id, row, outgoing, label }) =>
      <button className={styles.relatedResource} type="button" key={id} onClick={() => onSelect(row)}>
        <span aria-hidden="true">{outgoing ? '→' : '←'}</span>
        <span><small>{outgoing ? 'To' : 'From'} · {label}</small><strong>{row.name}</strong>
          {row.id !== row.name && <small>{row.id}</small>}
        </span>
      </button>)}
    {!connections.length && <p>No connected resources in this view.</p>}
    {connections.length > limit && <button type="button" className={styles.secondaryBtn} onClick={() => setLimit(limit + 12)}>Show more connections</button>}
  </section>;
}


function PlanningServiceIcon({ service, small = false }) {
  const src = PLANNING_ICON_PATHS[service.key];
  return <span className={`${styles.serviceIcon} ${small ? styles.serviceIconSmall : ''}`} style={{ '--service-color': service.color }}>
    {src ? <img src={src} alt="" /> : <span>{service.name.replace('Amazon ', '').replace('AWS ', '').split(' ').map((word) => word[0]).join('').slice(0, 2)}</span>}
  </span>;
}

function PlanningConnectionLabelField({ edge, otherNodeName, onCommit }) {
  const [draft, setDraft] = useState(edge.label || '');

  useEffect(() => {
    setDraft(edge.label || '');
  }, [edge.id, edge.label]);

  const commit = () => {
    const normalized = draft.trim();
    setDraft(normalized);
    onCommit(edge.id, normalized);
  };

  return <label className={styles.connectionLabelField}>
    <span>Connection label</span>
    <input
      value={draft}
      maxLength={MAX_PLANNING_CONNECTION_LABEL_LENGTH}
      placeholder="e.g. sends HTTPS traffic"
      aria-label={`Connection label with ${otherNodeName || 'service'}`}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={commit}
    />
  </label>;
}

function PlanningServiceNameField({ node, inputRef, onEdit }) {
  const [draft, setDraft] = useState(null);
  const originalNameRef = useRef(node.name);
  const hasEditedRef = useRef(false);

  const applyName = (name) => {
    if (name === node.name) return;
    onEdit(node.id, name, { coalesce: hasEditedRef.current });
    hasEditedRef.current = true;
  };

  return <label className={styles.nodeNameField}>
    <span>Display name</span>
    <input ref={inputRef} value={draft ?? node.name} maxLength={MAX_PLANNING_NODE_NAME_LENGTH}
      aria-label="Planning node display name"
      onFocus={() => {
        originalNameRef.current = node.name;
        hasEditedRef.current = false;
      }}
      onChange={(event) => {
        const value = event.currentTarget.value;
        const validName = value.trim().slice(0, MAX_PLANNING_NODE_NAME_LENGTH).trimEnd();
        setDraft(value);
        applyName(validName || originalNameRef.current);
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') applyName(originalNameRef.current);
        event.currentTarget.blur();
      }}
    />
  </label>;
}

const planningServiceByKey = new Map(PLANNING_SERVICES.map((service) => [service.key, service]));
const FINDER_PAGE_SIZE = 30;

function PlanningFinder({ nodes, edges, onChoose }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(FINDER_PAGE_SIZE);
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);
  const [unconnectedOnly, setUnconnectedOnly] = useState(false);
  const results = useMemo(() => {
    if (!open) return [];
    const matches = findPlanningNodes(nodes, planningServiceByKey, query);
    if (!unconnectedOnly) return matches;
    const connected = new Set(edges.flatMap(edge => [edge.source, edge.target]));
    return matches.filter(node => !connected.has(node.id));
  }, [nodes, edges, open, query, unconnectedOnly]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    function openFinder(event) {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'f') return;
      if (!nodes.length || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      setOpen(true);
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    window.addEventListener('keydown', openFinder);
    return () => window.removeEventListener('keydown', openFinder);
  }, [nodes.length]);

  const choose = (node) => {
    setOpen(false);
    onChoose(node);
  };

  return <div className={styles.plannerFinder} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={(event) => {
    if (open && ['ArrowDown', 'ArrowUp'].includes(event.key) && !event.nativeEvent.isComposing) {
      const buttons = [...resultsRef.current.querySelectorAll('button')];
      const current = buttons.indexOf(document.activeElement);
      if (!buttons.length) return;
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? Math.min(current + 1, buttons.length - 1) : current - 1;
      (buttons[next] || inputRef.current).focus();
      return;
    }
    if (!open || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    triggerRef.current?.focus();
  }}>
    <button ref={triggerRef} type="button" className={styles.secondaryBtn} disabled={!nodes.length}
      title="Find in plan (Ctrl+F / ⌘F)" aria-keyshortcuts="Control+f Meta+f"
      aria-expanded={open} aria-controls={open ? 'planning-finder-panel' : undefined}
      onClick={() => {
        setQuery('');
        setLimit(FINDER_PAGE_SIZE);
        setOpen(!open);
      }}>
      <Icon name="search" size={15} /> Find in plan
    </button>
    {open ? <div id="planning-finder-panel" className={styles.plannerFinderPanel} role="search" aria-label="Find services in this architecture">
      <label className={styles.searchBox}><Icon name="search" size={15} /><input
        ref={inputRef} value={query} placeholder="Name, service type, or resource ID" aria-label="Find a service in this architecture"
        onChange={(event) => { setQuery(event.target.value); setLimit(FINDER_PAGE_SIZE); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && results.length && !event.nativeEvent.isComposing) {
            event.preventDefault();
            choose(results[0]);
          }
        }}
      /></label>
      <label className={styles.finderFilter}><input type="checkbox" checked={unconnectedOnly}
        onChange={event => { setUnconnectedOnly(event.target.checked); setLimit(FINDER_PAGE_SIZE); }} />
        Only services without connections
      </label>
      <div ref={resultsRef} className={styles.plannerFinderResults}>
        {results.slice(0, limit).map((node) => {
          const service = planningServiceByKey.get(node.serviceKey);
          const name = node.name || service?.name || 'Untitled service';
          const subtitle = [service?.name !== name && service?.name, node.region, node.targetAvailabilityZone, node.resourceId].filter(Boolean).join(' · ');
          return <button type="button" key={node.id} className={styles.plannerFinderResult} onClick={() => choose(node)}>
            <PlanningServiceIcon service={service} small />
            <span><strong>{name}</strong>{subtitle ? <small>{subtitle}</small> : null}</span>
          </button>;
        })}
        {results.length > limit ? <button type="button" className={styles.secondaryBtn} onClick={() => setLimit(limit + FINDER_PAGE_SIZE)}>
          Show {Math.min(FINDER_PAGE_SIZE, results.length - limit)} more
        </button> : null}
      </div>
      <p role="status">{results.length ? `${results.length} ${results.length === 1 ? 'service' : 'services'}` : unconnectedOnly ? 'No unconnected services match.' : 'No services match your search.'}</p>
    </div> : null}
  </div>;
}

function PlanningWorkspace({ planning }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const {
    planningDocument,
    nodes,
    edges,
    canvasZoom,
    canvasPan,
    feedback,
    lastSavedAt,
    saveIssue,
    setNodes,
    setEdges,
    setCanvasZoom,
    setCanvasPan,
    renameDocument,
    createNewArchitecture,
    createArchitectureFromGraph,
    duplicateArchitecture,
    importArchitecture,
    terraformReview,
    finishTerraformReview,
    exportArchitecture,
    librarySummaries,
    readSavedArchitecture,
    openArchitecture,
    deleteArchitecture,
    undo,
    redo,
    canUndo,
    canRedo
  } = planning;
  const [selectedId, setSelectedId] = useState(null);
  const [canvasTool, setCanvasTool] = useState('select');
  const [connectionDrag, setConnectionDrag] = useState(null);
  const [connectionSourceId, setConnectionSourceId] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [nodePreview, setNodePreview] = useState(null);
  const [panPreview, setPanPreview] = useState(null);
  const [paletteWidth, setPaletteWidth] = useState(252);
  const [isCanvasPanning, setIsCanvasPanning] = useState(false);
  const [removalHover, setRemovalHover] = useState(false);
  const [nameDraft, setNameDraft] = useState(planningDocument.name);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const comparisonDialogRef = useRef(null);
  const cancelNameBlurRef = useRef(false);
  const architectureNameRef = useRef(null);
  const canvasRef = useRef(null);
  const canvasZoomRef = useRef(canvasZoom);
  const canvasPanRef = useRef(canvasPan);
  const pendingRevealIdRef = useRef(null);
  const importInputRef = useRef(null);
  const importRequestRef = useRef(null);
  const fileActionsTriggerRef = useRef(null);
  const templateTriggerRef = useRef(null);
  const nodeInteractionRef = useRef(null);
  const canvasPanInteractionRef = useRef(null);
  const canvasPanDidMoveRef = useRef(false);
  const paletteResizeRef = useRef(null);
  const documentPickerRef = useRef(null);
  const documentPickerTriggerRef = useRef(null);
  const paletteRef = useRef(null);
  const planningInspectorRef = useRef(null);
  const [documentMenuOpen, setDocumentMenuOpen] = useState(false);
  useEffect(() => () => {
    if (nodeInteractionRef.current?.frame != null) window.cancelAnimationFrame(nodeInteractionRef.current.frame);
    if (canvasPanInteractionRef.current?.frame != null) window.cancelAnimationFrame(canvasPanInteractionRef.current.frame);
  }, []);
  canvasZoomRef.current = canvasZoom;
  canvasPanRef.current = panPreview || canvasPan;
  const categories = ['All', ...new Set(PLANNING_SERVICES.map((service) => service.category))];
  const query = search.trim().toLowerCase();
  const availableServices = PLANNING_SERVICES.filter((service) => (selectedCategory === 'All' || service.category === selectedCategory) && (!query || service.name.toLowerCase().includes(query)));
  const serviceLimitReached = nodes.length >= MAX_PLANNING_NODES;
  const connectionLimitReached = edges.length >= MAX_PLANNING_EDGES;
  const displayNodes = nodePreview ? nodes.map((node) => node.id === nodePreview.id ? { ...node, ...nodePreview } : node) : nodes;
  const displayNodeById = new Map(displayNodes.map((node) => [node.id, node]));
  const displayPan = panPreview || canvasPan;
  const selectedNode = nodes.find((node) => node.id === selectedId);
  const selectedNodeService = selectedNode ? PLANNING_SERVICES.find((service) => service.key === selectedNode.serviceKey) : null;
  const selectedNodeIsSourceLinked = selectedNode && isSourceLinkedPlanningNode(selectedNode);
  const selectedServiceDetails = selectedNode ? PLANNING_SERVICE_DETAILS[selectedNode.serviceKey] : null;
  const selectedConnections = selectedNode
    ? edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id)
    : [];
  const drawingSource = nodes.find((node) => node.id === connectionDrag?.sourceId);
  const drawingTarget = nodes.find((node) => node.id === connectionDrag?.targetId);
  const connectionSource = nodes.find((node) => node.id === connectionSourceId);
  const previewConnection = drawingSource && connectionDrag?.point ? (() => {
    const sourceCenter = { x: drawingSource.x + (drawingSource.width || DEFAULT_PLANNING_NODE_WIDTH) / 2, y: drawingSource.y + (drawingSource.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 };
    const targetCenter = drawingTarget
      ? { x: drawingTarget.x + (drawingTarget.width || DEFAULT_PLANNING_NODE_WIDTH) / 2, y: drawingTarget.y + (drawingTarget.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 }
      : connectionDrag.point;
    const delta = { x: targetCenter.x - sourceCenter.x, y: targetCenter.y - sourceCenter.y };
    const sourceScale = Math.min(
      (drawingSource.width || DEFAULT_PLANNING_NODE_WIDTH) / 2 / Math.max(1, Math.abs(delta.x)),
      (drawingSource.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 / Math.max(1, Math.abs(delta.y))
    );
    const targetScale = drawingTarget ? Math.min(
      (drawingTarget.width || DEFAULT_PLANNING_NODE_WIDTH) / 2 / Math.max(1, Math.abs(delta.x)),
      (drawingTarget.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 / Math.max(1, Math.abs(delta.y))
    ) : 0;
    return {
      x1: sourceCenter.x + delta.x * sourceScale,
      y1: sourceCenter.y + delta.y * sourceScale,
      x2: targetCenter.x - delta.x * targetScale,
      y2: targetCenter.y - delta.y * targetScale
    };
  })() : null;
  const libraryOptions = librarySummaries.some((summary) => summary.id === planningDocument.id)
    ? librarySummaries
    : [{
        id: planningDocument.id,
        name: planningDocument.name,
        updatedAt: planningDocument.updatedAt,
        nodeCount: nodes.length,
        edgeCount: edges.length
      }, ...librarySummaries];
  const selectedArchitecture = libraryOptions.find((summary) => summary.id === planningDocument.id) || {
    name: planningDocument.name,
    nodeCount: nodes.length,
    edgeCount: edges.length
  };
  const autoSaving = feedback?.text === 'Saving changes…';
  const routineSaveFeedback = autoSaving || feedback?.text === 'Saved locally on this device.';
  const connectionHint = connectionLimitReached
    ? 'Connection limit reached. Remove a connection to add another.'
    : canvasTool === 'select'
      ? 'Drag to move services. Use Connect to link them.'
      : nodes.length < 2
        ? 'Add at least two services to connect them.'
        : connectionSource
          ? `From ${connectionSource.name}. Choose a destination service or press Esc to exit Connect.`
          : 'Click two services or drag from one to another. With a keyboard, press Enter on each.';

  useEffect(() => {
    setNameDraft(planningDocument.name);
  }, [planningDocument.id, planningDocument.name]);

  useEffect(() => {
    setSelectedId(null);
    setCanvasTool('select');
    setConnectionDrag(null);
    setConnectionSourceId(null);
    setNodePreview(null);
    setPanPreview(null);
  }, [planningDocument.id]);

  const commitDocumentName = () => {
    if (cancelNameBlurRef.current) {
      cancelNameBlurRef.current = false;
      return;
    }
    if (!renameDocument(nameDraft)) setNameDraft(planningDocument.name);
  };

  const focusPlanningNode = (node) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCanvasTool('select');
    setConnectionDrag(null);
    setConnectionSourceId(null);
    setSelectedId(node.id);
    const pan = panToPlanningNode(node, canvasZoomRef.current, canvas.getBoundingClientRect());
    canvasPanRef.current = pan;
    setCanvasPan(pan);
    const element = [...canvas.querySelectorAll('[data-planning-node-id]')]
      .find((candidate) => candidate.dataset.planningNodeId === node.id);
    element?.focus({ preventScroll: true });
  };

  const revealPlanningNode = useCallback((node) => {
    if (!canvasRef.current) return;
    const current = canvasPanRef.current;
    const pan = panToRevealPlanningNode(node, canvasZoomRef.current, current, canvasRef.current.getBoundingClientRect());
    if (pan.x === current.x && pan.y === current.y) return;
    canvasPanRef.current = pan;
    setCanvasPan(pan);
  }, [setCanvasPan]);

  useLayoutEffect(() => {
    const id = pendingRevealIdRef.current;
    if (!id) return;
    pendingRevealIdRef.current = null;
    const node = nodes.find((node) => node.id === id);
    if (node) revealPlanningNode(node);
  }, [nodes, revealPlanningNode]);

  const applyPlanningViewport = useCallback((viewport) => {
    canvasZoomRef.current = viewport.zoom;
    canvasPanRef.current = viewport.pan;
    setCanvasZoom(viewport.zoom);
    setCanvasPan(viewport.pan);
  }, [setCanvasZoom, setCanvasPan]);

  const fitArchitecture = () => {
    const viewport = fitPlanningNodes(nodes, canvasRef.current.getBoundingClientRect());
    if (viewport) applyPlanningViewport(viewport);
  };

  const createFromTemplate = (template) => {
    const existingNames = new Set([planningDocument.name,
      ...libraryOptions.filter(({ id }) => id !== planningDocument.id).map(({ name }) => name)]);
    let name = template.name;
    for (let number = 2; existingNames.has(name); number++) name = `${template.name} (${number})`;
    const graph = buildPlanningTemplateGraph(template);
    const viewport = fitPlanningNodes(graph.nodes, canvasRef.current.getBoundingClientRect());
    try {
      createArchitectureFromGraph({ ...graph, viewport }, name);
    } catch (error) {
      return `Could not create the architecture. ${error.message}`;
    }
  };

  const handleDocumentNameKeyDown = (event) => {
    if (event.nativeEvent.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      cancelNameBlurRef.current = true;
      setNameDraft(planningDocument.name);
    }
    event.currentTarget.blur();
  };

  const handleDocumentMenuKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setDocumentMenuOpen(false);
      documentPickerTriggerRef.current?.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = [...(documentPickerRef.current?.querySelectorAll('[role="menuitemradio"]') || [])];
    if (!options.length) return;
    event.preventDefault();
    const currentIndex = options.indexOf(document.activeElement);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? options.length - 1
        : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[nextIndex]?.focus();
  };

  const exportArchitectureSvg = () => {
    const artifact = createPlanningSvgArtifact(planningDocument, PLANNING_SERVICES);
    downloadPlanningSvgArtifact(artifact);
  };

  const handleImportFile = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    importRequestRef.current = file;
    try {
      const text = await file.text();
      if (importInputRef.current === input && importRequestRef.current === file) importArchitecture(text, file.name);
    } catch (error) {
      if (importInputRef.current === input && importRequestRef.current === file) importArchitecture('', `${file.name} (${error.message})`);
    } finally {
      if (importRequestRef.current === file) importRequestRef.current = null;
    }
  };

  const zoomPlanningCanvas = useCallback((factor, clientPoint) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nextViewport = getZoomedCanvasViewport({
      zoom: canvasZoomRef.current,
      pan: canvasPanRef.current,
      cursor: clientPoint
        ? { x: clientPoint.clientX - rect.left, y: clientPoint.clientY - rect.top }
        : { x: rect.width / 2, y: rect.height / 2 },
      factor,
      minZoom: MIN_PLANNING_ZOOM,
      maxZoom: MAX_PLANNING_ZOOM,
      viewport: { width: rect.width, height: rect.height },
      canvasSize: PLANNING_CANVAS_SIZE
    });
    if (nextViewport.zoom === canvasZoomRef.current
      && nextViewport.pan.x === canvasPanRef.current.x && nextViewport.pan.y === canvasPanRef.current.y) return;
    applyPlanningViewport(nextViewport);
  }, [applyPlanningViewport]);

  const handleCanvasWheel = useCallback((event) => {
    const factor = getWheelZoomFactor(event);
    if (factor === 1) return;
    event.preventDefault();
    zoomPlanningCanvas(factor, event);
  }, [zoomPlanningCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    canvas.addEventListener('wheel', handleCanvasWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleCanvasWheel);
  }, [handleCanvasWheel]);

  useEffect(() => {
    if (!documentMenuOpen) return undefined;
    const closeOnOutsidePress = (event) => {
      if (!documentPickerRef.current?.contains(event.target)) setDocumentMenuOpen(false);
    };
    window.addEventListener('pointerdown', closeOnOutsidePress);
    return () => window.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [documentMenuOpen]);

  useEffect(() => {
    if (!documentMenuOpen) return;
    documentPickerRef.current?.querySelector('[aria-checked="true"]')?.focus();
  }, [documentMenuOpen]);

  useEffect(() => {
    const handleShortcut = (event) => {
      if (terraformReview || templatesOpen || comparisonDialogRef.current?.open || event.defaultPrevented || event.isComposing) return;
      const direction = getKeyboardZoomDirection(event);
      const reset = (event.ctrlKey || event.metaKey) && event.key === '0';
      if (!direction && !reset) return;
      event.preventDefault();
      const zoom = canvasZoomRef.current;
      const targetZoom = reset ? DEFAULT_PLANNING_ZOOM : Math.max(MIN_PLANNING_ZOOM, zoom + direction * 0.1);
      zoomPlanningCanvas(targetZoom / zoom);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [templatesOpen, terraformReview, zoomPlanningCanvas]);

  const automaticPosition = (source) => {
    const canvas = canvasRef.current;
    const viewport = canvas.getBoundingClientRect();
    const overview = canvas.querySelector(`.${styles.planOverview}`)?.getBoundingClientRect();
    const { x, y, pan } = findServicePlacement(nodes, viewport, canvasZoom, canvasPan, source, overview);
    if (pan.x !== canvasPan.x || pan.y !== canvasPan.y) setCanvasPan(pan);
    return { x, y };
  };

  const placeService = (service, dropPoint) => {
    if (serviceLimitReached) return;
    const point = dropPoint ? {
      x: Math.max(18, Math.min(PLANNING_CANVAS_SIZE - DEFAULT_PLANNING_NODE_WIDTH - 18, dropPoint.x)),
      y: Math.max(18, Math.min(PLANNING_CANVAS_SIZE - DEFAULT_PLANNING_NODE_HEIGHT - 18, dropPoint.y))
    } : automaticPosition();
    const id = `${service.key}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const node = {
      id,
      serviceKey: service.key,
      ...point,
      width: DEFAULT_PLANNING_NODE_WIDTH,
      height: DEFAULT_PLANNING_NODE_HEIGHT,
      name: service.name
    };
    pendingRevealIdRef.current = id;
    setNodes((current) => current.length < MAX_PLANNING_NODES ? [...current, node] : current);
    setSelectedId(id);
  };

  const serviceNameInputRef = useRef(null);
  const serviceTypeSelectRef = useRef(null);
  const duplicateSelectedService = () => {
    if (!selectedNode || serviceLimitReached) return;
    const { serviceKey, width, height, name } = selectedNode;
    const suffix = ' (copy)';
    const copy = {
      id: `${serviceKey}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.slice(0, MAX_PLANNING_NODE_NAME_LENGTH - suffix.length).trimEnd() + suffix,
      serviceKey,
      width,
      height,
      ...automaticPosition(selectedNode)
    };
    pendingRevealIdRef.current = copy.id;
    setNodes(current => current.length < MAX_PLANNING_NODES ? [...current, copy] : current);
    setSelectedId(copy.id);
    window.requestAnimationFrame(() => {
      serviceNameInputRef.current?.focus();
      serviceNameInputRef.current?.select();
    });
    setCanvasTool('select');
    setConnectionSourceId(null);
    setConnectionDrag(null);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const key = event.dataTransfer.getData('application/aws-service');
    const service = PLANNING_SERVICES.find((item) => item.key === key);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (service && rect) placeService(service, {
      x: (event.clientX - rect.left - displayPan.x) / canvasZoom - (DEFAULT_PLANNING_NODE_WIDTH / 2),
      y: (event.clientY - rect.top - displayPan.y) / canvasZoom - (DEFAULT_PLANNING_NODE_HEIGHT / 2)
    });
  };

  const addConnection = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId || connectionLimitReached) return;
    const id = window.crypto?.randomUUID?.() || `connection-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setEdges((current) => current.length >= MAX_PLANNING_EDGES || current.some((edge) => edge.source === sourceId && edge.target === targetId)
      ? current
      : [...current, { id, source: sourceId, target: targetId }]);
    setSelectedId(sourceId);
  };

  const canvasPointFromClient = (clientX, clientY) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: (clientX - rect.left - canvasPanRef.current.x) / canvasZoomRef.current,
      y: (clientY - rect.top - canvasPanRef.current.y) / canvasZoomRef.current
    };
  };

  const connectionNodeAt = (clientX, clientY) => {
    const element = document.elementFromPoint(clientX, clientY)?.closest('[data-planning-node-id]');
    return element && canvasRef.current?.contains(element) ? element.dataset.planningNodeId : null;
  };

  const activateNode = (nodeId) => {
    if (canvasTool === 'select') {
      setSelectedId(nodeId);
      return;
    }
    if (connectionSource && connectionSource.id !== nodeId) {
      addConnection(connectionSource.id, nodeId);
      setConnectionSourceId(null);
    } else {
      setSelectedId(nodeId);
      setConnectionSourceId(connectionSource ? null : nodeId);
    }
  };

  const handleNodeKeyDown = (event, node) => {
    if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) activateNode(node.id);
  };

  const beginConnectionDrag = (event, node) => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.isPrimary || connectionDrag) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setConnectionDrag({
      sourceId: node.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY
    });
  };

  const moveConnectionDrag = (event) => {
    if (!connectionDrag || connectionDrag.pointerId !== event.pointerId) return;
    const { clientX, clientY } = event;
    if (!connectionDrag.point && Math.hypot(clientX - connectionDrag.startX, clientY - connectionDrag.startY) < 6) return;
    const targetId = connectionNodeAt(clientX, clientY);
    setConnectionDrag({
      ...connectionDrag,
      point: canvasPointFromClient(clientX, clientY),
      targetId: targetId === connectionDrag.sourceId ? null : targetId
    });
  };

  const endConnectionDrag = (event, cancelled = false) => {
    if (!connectionDrag || connectionDrag.pointerId !== event.pointerId) return;
    setConnectionDrag(null);
    if (cancelled) return;
    const { sourceId, point, startX, startY } = connectionDrag;
    const { clientX, clientY } = event;
    const targetId = connectionNodeAt(clientX, clientY);
    if (!point && targetId === sourceId && Math.hypot(clientX - startX, clientY - startY) < 6) {
      event.target.closest('[data-planning-node-id]')?.focus();
      activateNode(sourceId);
    } else {
      setConnectionSourceId(null);
      addConnection(sourceId, targetId);
    }
  };

  const commitInspectorInput = () => {
    const input = document.activeElement;
    if (input instanceof HTMLInputElement && planningInspectorRef.current?.contains(input)) input.blur();
  };

  const beginDrag = (event, node) => {
    if (event.button !== 0) return;
    commitInspectorInput();
    if (canvasTool === 'draw') {
      beginConnectionDrag(event, node);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    nodeInteractionRef.current = {
      type: 'drag',
      id: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.x,
      startY: node.y,
      startWidth: node.width || DEFAULT_PLANNING_NODE_WIDTH,
      startHeight: node.height || DEFAULT_PLANNING_NODE_HEIGHT,
      paletteBounds: paletteRef.current?.getBoundingClientRect(),
      latest: null,
      frame: null
    };
    setDraggingId(node.id);
  };

  const beginNodeResize = (event, node) => {
    if (event.button !== 0) return;
    if (canvasTool === 'draw') { event.stopPropagation(); return; }
    commitInspectorInput();
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    nodeInteractionRef.current = {
      type: 'resize',
      id: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: node.x,
      startY: node.y,
      startWidth: node.width || DEFAULT_PLANNING_NODE_WIDTH,
      startHeight: node.height || DEFAULT_PLANNING_NODE_HEIGHT,
      latest: null,
      frame: null
    };
    setSelectedId(node.id);
  };

  const moveNode = (event) => {
    const interaction = nodeInteractionRef.current;
    if (!interaction || !canvasRef.current) return;
    const paletteBounds = interaction.paletteBounds;
    const overRemovalZone = interaction.type === 'drag' && Boolean(paletteBounds && event.clientX >= paletteBounds.left && event.clientX <= paletteBounds.right && event.clientY >= paletteBounds.top && event.clientY <= paletteBounds.bottom);
    setRemovalHover((current) => current === overRemovalZone ? current : overRemovalZone);
    const deltaX = (event.clientX - interaction.startClientX) / canvasZoomRef.current;
    const deltaY = (event.clientY - interaction.startClientY) / canvasZoomRef.current;
    const preview = interaction.type === 'resize' ? {
      id: interaction.id,
      width: Math.max(MIN_PLANNING_NODE_WIDTH, Math.min(PLANNING_CANVAS_SIZE - interaction.startX - 10, interaction.startWidth + deltaX)),
      height: Math.max(MIN_PLANNING_NODE_HEIGHT, Math.min(PLANNING_CANVAS_SIZE - interaction.startY - 10, interaction.startHeight + deltaY))
    } : {
      id: interaction.id,
      x: Math.max(10, Math.min(PLANNING_CANVAS_SIZE - interaction.startWidth - 10, interaction.startX + deltaX)),
      y: Math.max(10, Math.min(PLANNING_CANVAS_SIZE - interaction.startHeight - 10, interaction.startY + deltaY))
    };
    interaction.latest = preview;
    if (interaction.frame == null) interaction.frame = window.requestAnimationFrame(() => {
      interaction.frame = null;
      if (nodeInteractionRef.current === interaction) setNodePreview(interaction.latest);
    });
  };

  const endNodeInteraction = (event, cancelled = false) => {
    const interaction = nodeInteractionRef.current;
    if (!interaction) return;
    if (interaction.frame != null) window.cancelAnimationFrame(interaction.frame);
    const paletteBounds = interaction.paletteBounds;
    const droppedInPalette = !cancelled && interaction.type === 'drag' && event && paletteBounds && event.clientX >= paletteBounds.left && event.clientX <= paletteBounds.right && event.clientY >= paletteBounds.top && event.clientY <= paletteBounds.bottom;
    if (droppedInPalette) {
      setNodes((current) => current.filter((node) => node.id !== interaction.id));
      setEdges((current) => current.filter((edge) => edge.source !== interaction.id && edge.target !== interaction.id));
      setSelectedId((current) => current === interaction.id ? null : current);
      setConnectionSourceId((current) => current === interaction.id ? null : current);
    } else if (!cancelled && interaction.latest && (interaction.type === 'drag'
      ? interaction.latest.x !== interaction.startX || interaction.latest.y !== interaction.startY
      : interaction.latest.width !== interaction.startWidth || interaction.latest.height !== interaction.startHeight)) {
      setNodes((current) => current.map((node) => node.id === interaction.id ? { ...node, ...interaction.latest } : node));
    }
    nodeInteractionRef.current = null;
    setNodePreview(null);
    setRemovalHover(false);
    setDraggingId(null);
  };

  const beginCanvasPan = (event) => {
    if (event.button !== 0 || event.target.closest('[data-planning-node]')) return;
    commitInspectorInput();
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    canvasPanInteractionRef.current = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: canvasPanRef.current.x,
      startY: canvasPanRef.current.y,
      bounds: canvasRef.current?.getBoundingClientRect(),
      latest: null,
      frame: null
    };
    canvasPanDidMoveRef.current = false;
    setIsCanvasPanning(true);
  };

  const moveCanvasPan = (event) => {
    const interaction = canvasPanInteractionRef.current;
    const rect = interaction?.bounds;
    if (!interaction || !rect) return;
    const minX = Math.min(0, rect.width - PLANNING_CANVAS_SIZE * canvasZoomRef.current);
    const minY = Math.min(0, rect.height - PLANNING_CANVAS_SIZE * canvasZoomRef.current);
    if (Math.abs(event.clientX - interaction.startClientX) > 2 || Math.abs(event.clientY - interaction.startClientY) > 2) canvasPanDidMoveRef.current = true;
    interaction.latest = {
      x: Math.min(0, Math.max(minX, interaction.startX + event.clientX - interaction.startClientX)),
      y: Math.min(0, Math.max(minY, interaction.startY + event.clientY - interaction.startClientY))
    };
    canvasPanRef.current = interaction.latest;
    if (interaction.frame == null) interaction.frame = window.requestAnimationFrame(() => {
      interaction.frame = null;
      if (canvasPanInteractionRef.current === interaction) setPanPreview(interaction.latest);
    });
  };

  const endCanvasPan = (cancelled = false) => {
    const interaction = canvasPanInteractionRef.current;
    if (!interaction) return;
    if (interaction.frame != null) window.cancelAnimationFrame(interaction.frame);
    if (!cancelled && interaction.latest && (interaction.latest.x !== interaction.startX || interaction.latest.y !== interaction.startY)) setCanvasPan(interaction.latest);
    else canvasPanRef.current = canvasPan;
    canvasPanInteractionRef.current = null;
    setPanPreview(null);
    setIsCanvasPanning(false);
  };

  const handleCanvasClick = () => {
    if (canvasPanDidMoveRef.current) {
      canvasPanDidMoveRef.current = false;
      return;
    }
    setSelectedId(null);
    setConnectionSourceId(null);
  };

  const resizeSelectedNodeByKeyboard = (event, node) => {
    const step = event.shiftKey ? 24 : 8;
    const changes = {
      ArrowRight: [step, 0],
      ArrowLeft: [-step, 0],
      ArrowDown: [0, step],
      ArrowUp: [0, -step]
    };
    if (!changes[event.key]) return;
    event.preventDefault();
    event.stopPropagation();
    const [widthDelta, heightDelta] = changes[event.key];
    setNodes((current) => current.map((item) => item.id === node.id ? {
      ...item,
      width: Math.max(MIN_PLANNING_NODE_WIDTH, Math.min(PLANNING_CANVAS_SIZE - item.x - 10, (item.width || DEFAULT_PLANNING_NODE_WIDTH) + widthDelta)),
      height: Math.max(MIN_PLANNING_NODE_HEIGHT, Math.min(PLANNING_CANVAS_SIZE - item.y - 10, (item.height || DEFAULT_PLANNING_NODE_HEIGHT) + heightDelta))
    } : item));
  };

  const beginPaletteResize = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    paletteResizeRef.current = { startClientX: event.clientX, startWidth: paletteWidth };
  };

  const movePaletteResize = (event) => {
    if (!paletteResizeRef.current) return;
    setPaletteWidth(Math.max(190, Math.min(420, paletteResizeRef.current.startWidth + event.clientX - paletteResizeRef.current.startClientX)));
  };

  const endPaletteResize = () => {
    paletteResizeRef.current = null;
  };

  const resizePaletteByKeyboard = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.shiftKey ? 40 : 16;
    setPaletteWidth((current) => Math.max(190, Math.min(420, current + (event.key === 'ArrowRight' ? step : -step))));
  };

  const renameNode = (id, name, options) => {
    setNodes((current) => current.map((node) => node.id === id ? { ...node, name } : node), options);
  };

  const changeSelectedNodeService = (serviceKey) => {
    const changeService = (node) => changePlanningNodeService(node, serviceKey, planningServiceByKey);
    if (changeService(selectedNode) === selectedNode) return;
    setNodes((current) => current.map((node) => node.id === selectedId ? changeService(node) : node));
  };

  const removeNode = useCallback((nodeId) => {
    setNodes((current) => current.filter((node) => node.id !== nodeId));
    setEdges((current) => current.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
    setSelectedId((current) => current === nodeId ? null : current);
    setConnectionSourceId((current) => current === nodeId ? null : current);
    setConnectionDrag((current) => current?.sourceId === nodeId || current?.targetId === nodeId ? null : current);
  }, [setEdges, setNodes]);

  const removeEdge = useCallback((edgeId) => {
    setEdges((current) => current.filter((edge) => edge.id !== edgeId));
  }, [setEdges]);

  const updateConnectionLabel = useCallback((edgeId, label) => {
    setEdges((current) => updatePlanningConnectionLabel(current, edgeId, label));
  }, [setEdges]);

  useEffect(() => {
    const handlePlanningShortcut = (event) => {
      if (terraformReview || templatesOpen || document.querySelector('dialog[open]')) return;
      if (comparisonDialogRef.current?.open) return;
      const target = event.target;
      const isDocumentMenuItem = target instanceof HTMLElement && target.closest('[role="menuitemradio"]');
      const isUndoRedoShortcut = (event.ctrlKey || event.metaKey)
        && ['z', 'y'].includes(event.key.toLowerCase());
      if (isDocumentMenuItem && !isUndoRedoShortcut) return;
      if (event.key === 'Escape' && canvasTool === 'draw') {
        setCanvasTool('select');
        setConnectionDrag(null);
        setConnectionSourceId(null);
        return;
      }
      const isEditing = target instanceof HTMLElement
        && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
      if (isEditing && !(target === serviceTypeSelectRef.current && isUndoRedoShortcut)) return;

      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (!modifier && selectedId && (event.key === 'Delete' || event.key === 'Backspace')) {
        event.preventDefault();
        removeNode(selectedId);
      }
    };
    window.addEventListener('keydown', handlePlanningShortcut);
    return () => window.removeEventListener('keydown', handlePlanningShortcut);
  }, [canvasTool, redo, removeNode, selectedId, templatesOpen, terraformReview, undo]);

  return <>
    {templatesOpen ? <ArchitectureTemplates
      renderServiceIcon={(serviceKey) => <PlanningServiceIcon service={planningServiceByKey.get(serviceKey)} small />}
      onCreate={createFromTemplate}
      onClose={(created) => {
        setTemplatesOpen(false);
        (created ? architectureNameRef.current : templateTriggerRef.current)?.focus({ preventScroll: true });
      }}
    /> : null}
    {comparisonOpen ? <ArchitectureComparison
      dialogRef={comparisonDialogRef}
      current={planningDocument}
      summaries={librarySummaries}
      readSavedArchitecture={readSavedArchitecture}
      serviceCatalog={planningServiceByKey}
      onClose={(nodeId) => {
        setComparisonOpen(false);
        const node = nodes.find(({ id }) => id === nodeId);
        if (node) {
          canvasRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          focusPlanningNode(node);
        } else {
          fileActionsTriggerRef.current?.focus();
        }
      }}
    /> : null}
    <div className={styles.planningToolbar}>
      <div className={styles.workspaceHeading}><h1>Architecture planner</h1></div>
      <div className={styles.planningActions}>
        <div className={`${styles.documentPicker} ${documentMenuOpen ? styles.documentPickerOpen : ''}`} ref={documentPickerRef}>
          <button
            className={styles.documentPickerTrigger}
            type="button"
            ref={documentPickerTriggerRef}
            aria-label={`Open architecture. Current: ${selectedArchitecture.name}, ${selectedArchitecture.nodeCount} ${selectedArchitecture.nodeCount === 1 ? 'service' : 'services'}`}
            aria-expanded={documentMenuOpen}
            aria-haspopup="menu"
            aria-controls={documentMenuOpen ? 'architecture-menu' : undefined}
            title={`${selectedArchitecture.name} · ${selectedArchitecture.nodeCount} service${selectedArchitecture.nodeCount === 1 ? '' : 's'}`}
            onClick={() => setDocumentMenuOpen((open) => !open)}
            onKeyDown={(event) => {
              if (!documentMenuOpen && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                event.preventDefault();
                setDocumentMenuOpen(true);
              }
            }}
          >
            <span className={styles.documentPickerGlyph}><Icon name="layers" size={15} /></span>
            <span className={styles.documentPickerName}>Architectures</span>
            <span className={styles.documentPickerCount}>{selectedArchitecture.nodeCount} service{selectedArchitecture.nodeCount === 1 ? '' : 's'}</span>
            <Icon name="chevronDown" size={15} />
          </button>
          {documentMenuOpen ? <div
            className={styles.documentMenu}
            id="architecture-menu"
            role="menu"
            aria-label="Saved architectures"
            onKeyDown={handleDocumentMenuKeyDown}
          >
            <div className={styles.documentMenuHeader} role="presentation"><span>Saved architectures</span><small>{libraryOptions.length}</small></div>
            <div className={styles.documentMenuList} role="group" aria-label="Architecture choices">
              {getArchitecturePickerRows(libraryOptions).map(({ id, name, serviceCount, connectionCount, editedAtLabel, idLabel }) => {
                const isCurrent = id === planningDocument.id;
                const services = `${serviceCount} service${serviceCount === 1 ? '' : 's'}`;
                const connections = `${connectionCount} connection${connectionCount === 1 ? '' : 's'}`;
                const cues = [editedAtLabel && `Edited ${editedAtLabel}`, idLabel && `ID ${idLabel}`].filter(Boolean);
                const accessibleName = [name, services, connections, ...cues, isCurrent && 'current architecture'].filter(Boolean).join(', ');
                return <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isCurrent}
                  aria-label={accessibleName}
                  className={`${styles.documentMenuOption} ${isCurrent ? styles.documentMenuOptionCurrent : ''}`}
                  title={name}
                  onClick={() => {
                    openArchitecture(id);
                    setDocumentMenuOpen(false);
                    documentPickerTriggerRef.current?.focus();
                  }}
                >
                  <span className={styles.documentMenuOptionGlyph}><Icon name="layers" size={16} /></span>
                  <span className={styles.documentMenuOptionText}>
                    <strong>{name}</strong>
                    <small>{services} <i>·</i> {connections}</small>
                    {cues.length > 0 ? <small className={styles.documentMenuOptionCue}>{cues.join(' · ')}</small> : null}
                  </span>
                  <span className={styles.documentMenuOptionCheck} aria-hidden="true">{isCurrent ? <Icon name="check" size={15} /> : null}</span>
                </button>;
              })}
            </div>
          </div> : null}
        </div>
        <details
          className={styles.fileActions}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary').focus();
            }
          }}
        >
          <summary ref={fileActionsTriggerRef}>File <Icon name="chevronDown" size={14} /></summary>
          <div onClick={(event) => {
            const menu = event.currentTarget.parentElement;
            menu.open = false;
            menu.querySelector('summary').focus();
          }}>
            <button className={styles.quietBtn} type="button" aria-haspopup="dialog" onClick={() => {
              templateTriggerRef.current = fileActionsTriggerRef.current;
              setTemplatesOpen(true);
            }}><Icon name="grid" size={15} /> New from template</button>
            <button className={styles.quietBtn} type="button" onClick={() => importInputRef.current?.click()}><Icon name="upload" size={15} /> Import JSON</button>
            <button className={styles.quietBtn} type="button" onClick={exportArchitecture}><Icon name="download" size={15} /> Export JSON</button>
            <button className={styles.quietBtn} type="button" onClick={exportArchitectureSvg}><Icon name="download" size={15} /> Export SVG</button>
            <button className={styles.quietBtn} type="button" onClick={duplicateArchitecture}><Icon name="layers" size={15} /> Duplicate architecture</button>
            <button className={styles.quietBtn} type="button" aria-haspopup="dialog" onClick={() => setComparisonOpen(true)}><Icon name="list" size={15} /> Compare architecture</button>
            <button className={`${styles.quietBtn} ${styles.deleteArchitectureAction}`} type="button" onClick={() => deleteArchitecture(planningDocument.id)}><Icon name="trash" size={14} /> Delete architecture</button>
          </div>
        </details>
        <input ref={importInputRef} hidden type="file" accept=".json,.awsome.json,.graphivo.json,application/json" onChange={handleImportFile} tabIndex={-1} />
        <div className={styles.actionSet} role="group" aria-label="Edit architecture">
          <button className={styles.quietBtn} type="button" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)"><Icon name="undo" size={15} /> Undo</button>
          <button className={styles.quietBtn} type="button" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)"><Icon name="redo" size={15} /> Redo</button>
        </div>
        <button className={styles.primaryBtn} type="button" onClick={createNewArchitecture}><Icon name="plus" size={16} /> New architecture</button>
      </div>
    </div>
    {feedback && !routineSaveFeedback ? <div className={`${styles.planningFeedback} ${styles[`planningFeedback${feedback.type.charAt(0).toUpperCase()}${feedback.type.slice(1)}`]}`} role={feedback.type === 'error' ? 'alert' : 'status'}><Icon name={feedback.type === 'error' ? 'info' : 'layers'} size={14} /><span>{feedback.text}</span></div> : null}
    {terraformReview ? <TerraformPlanReview review={terraformReview} onFinish={finishTerraformReview}
      onClose={() => fileActionsTriggerRef.current?.focus()} /> : null}
    <div className={styles.planningLayout} style={{ '--palette-width': `${paletteWidth}px` }}>
      <aside ref={paletteRef} className={`${styles.servicePalette} ${removalHover ? styles.servicePaletteRemovalTarget : ''}`} aria-label="AWS service palette">
        {removalHover ? <div className={styles.removalDropHint}>Release to remove from diagram</div> : null}
        <div className={styles.paletteHeader}><h2>Service library</h2><span className={styles.libraryCount} title={`${PLANNING_SERVICES.length} AWS services`}>{PLANNING_SERVICES.length}</span></div>
        <label className={styles.searchBox}><Icon name="search" size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search services" aria-label="Search AWS services" /></label>
        <label className={styles.categoryPicker}>
          <span>Service category</span>
          <select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
            {categories.map((category) => <option key={category} value={category}>{category === 'All' ? 'All services' : category}</option>)}
          </select>
        </label>
        {serviceLimitReached ? <p className={styles.serviceLimitNotice} role="status">Service limit reached. Remove a service to add another.</p> : null}
        <div className={styles.serviceList}>
          {availableServices.map((service) => <button key={service.key} type="button" className={styles.serviceCard}
            disabled={serviceLimitReached} draggable={!serviceLimitReached} onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'copy';
              event.dataTransfer.setData('application/aws-service', service.key);
            }} onClick={() => placeService(service)}><PlanningServiceIcon service={service} small /><span><strong>{service.name}</strong><small>{service.category}</small></span><Icon name="plus" size={14} /></button>)}
          {!availableServices.length ? <div className={styles.serviceListEmpty}>
            <p role="status">No matching services.</p>
            <button className={styles.secondaryBtn} type="button" onClick={() => {
              setSearch('');
              setSelectedCategory('All');
              paletteRef.current?.querySelector('input')?.focus();
            }}>Clear service filters</button>
          </div> : null}
        </div>
        <div
          className={styles.paletteResizeHandle}
          role="separator"
          aria-label="Resize AWS service library"
          aria-orientation="vertical"
          aria-valuemin="190"
          aria-valuemax="420"
          aria-valuenow={Math.round(paletteWidth)}
          tabIndex={0}
          onPointerDown={beginPaletteResize}
          onPointerMove={movePaletteResize}
          onPointerUp={endPaletteResize}
          onPointerCancel={endPaletteResize}
          onKeyDown={resizePaletteByKeyboard}
          title="Drag left or right to resize the service library"
        ><Icon name="resizeHorizontal" size={15} /></div>
      </aside>
      <section className={styles.planningCanvasPanel} aria-label="AWS architecture canvas">
        <div className={styles.planningCanvasTop}>
          <div className={styles.canvasTitle}>
            <Icon name="layers" size={15} />
            <input ref={architectureNameRef} aria-label="Architecture name" title="Rename architecture" maxLength={120} value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} onBlur={commitDocumentName} onKeyDown={handleDocumentNameKeyDown} />
            <small data-save-error={!autoSaving && Boolean(saveIssue)}>{autoSaving ? 'Saving…' : saveIssue || (lastSavedAt ? 'Saved locally' : 'Draft')}</small>
          </div>
          <div className={styles.canvasMeta}>
            <div className={styles.planningToolSwitch} role="group" aria-label="Canvas tools">
              <button type="button" aria-pressed={canvasTool === 'select'} className={canvasTool === 'select' ? styles.planningToolActive : ''} onClick={() => {
                setCanvasTool('select');
                setConnectionDrag(null);
                setConnectionSourceId(null);
              }} title="Select and move services"><Icon name="cursor" size={15} />Select</button>
              <button type="button" aria-pressed={canvasTool === 'draw'} className={canvasTool === 'draw' ? styles.planningToolActive : ''}
                disabled={connectionLimitReached} onClick={() => setCanvasTool('draw')}><Icon name="pen" size={15} />Connect</button>
            </div>
            <div className={styles.planningZoom}>
              <button className={styles.secondaryBtn} type="button" disabled={!nodes.length} onClick={fitArchitecture}
                aria-label="Fit architecture to view" title="Fit architecture to view"><Icon name="fit" size={15} /> Fit</button>
              <span title="Scroll on the canvas to zoom">{Math.round(canvasZoom * 100)}%</span>
            </div>
            <PlanningFinder key={planningDocument.id} nodes={nodes} edges={edges} onChoose={focusPlanningNode} />
          </div>
        </div>
        <div className={`${styles.planningCanvas} ${isCanvasPanning ? styles.planningCanvasPanning : ''} ${canvasTool === 'draw' ? styles.planningCanvasDrawing : ''}`} ref={canvasRef} onPointerDown={beginCanvasPan} onDragOver={(event) => event.preventDefault()} onDrop={handleDrop} onPointerMove={(event) => { moveCanvasPan(event); moveNode(event); moveConnectionDrag(event); }} onPointerUp={(event) => { endCanvasPan(); endNodeInteraction(event); endConnectionDrag(event); }} onPointerCancel={(event) => { endCanvasPan(true); endNodeInteraction(event, true); endConnectionDrag(event, true); }} onLostPointerCapture={(event) => endConnectionDrag(event, true)} onClick={handleCanvasClick}>
          <div className={styles.planningCanvasSurface} style={{ '--canvas-zoom': canvasZoom, '--canvas-pan-x': `${displayPan.x}px`, '--canvas-pan-y': `${displayPan.y}px` }}>
          <div className={styles.canvasGrid} />
          {edges.length || previewConnection ? <svg className={styles.connectionLayer} aria-hidden="true">
            <defs><marker id="planning-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker><marker id="planning-preview-arrow" className={styles.previewMarker} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
            {edges.map((edge) => {
              const source = displayNodeById.get(edge.source);
              const target = displayNodeById.get(edge.target);
              if (!source || !target) return null;
              const sourceCenter = { x: source.x + (source.width || DEFAULT_PLANNING_NODE_WIDTH) / 2, y: source.y + (source.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 };
              const targetCenter = { x: target.x + (target.width || DEFAULT_PLANNING_NODE_WIDTH) / 2, y: target.y + (target.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 };
              const delta = { x: targetCenter.x - sourceCenter.x, y: targetCenter.y - sourceCenter.y };
              const sourceScale = Math.min(
                (source.width || DEFAULT_PLANNING_NODE_WIDTH) / 2 / Math.max(1, Math.abs(delta.x)),
                (source.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 / Math.max(1, Math.abs(delta.y))
              );
              const targetScale = Math.min(
                (target.width || DEFAULT_PLANNING_NODE_WIDTH) / 2 / Math.max(1, Math.abs(delta.x)),
                (target.height || DEFAULT_PLANNING_NODE_HEIGHT) / 2 / Math.max(1, Math.abs(delta.y))
              );
              const x1 = sourceCenter.x + (delta.x * sourceScale);
              const y1 = sourceCenter.y + (delta.y * sourceScale);
              const x2 = targetCenter.x - (delta.x * targetScale);
              const y2 = targetCenter.y - (delta.y * targetScale);
              const captionWidth = Math.min(DEFAULT_PLANNING_NODE_WIDTH,
                source.width || DEFAULT_PLANNING_NODE_WIDTH, target.width || DEFAULT_PLANNING_NODE_WIDTH);
              return <g key={edge.id}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} />
                {edge.label ? <foreignObject x={(sourceCenter.x + targetCenter.x - captionWidth) / 2}
                  y={(sourceCenter.y + targetCenter.y) / 2 - 24} width={captionWidth} height={18}>
                  <div className={styles.connectionCaption}>{edge.label}</div>
                </foreignObject> : null}
              </g>;
            })}
            {previewConnection ? <line className={styles.connectionPreview} {...previewConnection} /> : null}
          </svg> : null}
          {displayNodes.map((node) => <div
            key={node.id}
            role="button"
            tabIndex={0}
            data-planning-node="true"
            data-planning-node-id={node.id}
            aria-label={`${node.name} architecture node`}
            className={`${styles.planningNode} ${selectedId === node.id ? styles.planningNodeSelected : ''} ${(connectionDrag?.point ? connectionDrag.sourceId : connectionSourceId) === node.id ? styles.planningNodeSource : ''} ${connectionDrag?.targetId === node.id ? styles.planningNodeTarget : ''} ${draggingId === node.id ? styles.planningNodeDragging : ''}`}
            style={{ left: node.x, top: node.y, width: node.width || DEFAULT_PLANNING_NODE_WIDTH, height: node.height || DEFAULT_PLANNING_NODE_HEIGHT, ...getPlanningNodeVisualStyle(node) }}
            onFocus={() => revealPlanningNode(node)}
            onPointerDown={(event) => beginDrag(event, node)}
            onClick={(event) => {
              event.stopPropagation();
              if (canvasTool === 'select' || event.detail === 0) activateNode(node.id);
            }}
            onKeyDown={(event) => handleNodeKeyDown(event, node)}
          >
            <PlanningServiceIcon service={PLANNING_SERVICES.find((service) => service.key === node.serviceKey)} /><span className={styles.planningNodeLabel} title={node.name}>{node.name}</span>
            <span
              className={styles.nodeResizeHandle}
              role="button"
              tabIndex={0}
              aria-label={`Resize ${node.name}`}
              title="Drag to resize this service box"
              onPointerDown={(event) => beginNodeResize(event, node)}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => resizeSelectedNodeByKeyboard(event, node)}
            ><Icon name="resizeDiagonal" size={15} /></span>
          </div>)}
          </div>
          {!nodes.length ? <div className={styles.planningEmpty}>
            <span><Icon name="grid" size={24} /></span>
            <h2>Start an architecture</h2>
            <p>Add a service from the library or open a template to get started.</p>
            <button className={styles.secondaryBtn} type="button" aria-haspopup="dialog" onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                templateTriggerRef.current = event.currentTarget;
                setTemplatesOpen(true);
              }}>Use a template</button>
          </div> : null}
        </div>
        {nodes.length || canvasTool === 'draw' ? <div className={`${styles.connectionHelper} ${canvasTool === 'draw' ? styles.connectionHelperDrawing : ''}`}>
          <span role="status">{connectionHint}</span>
          {nodes.length > 0 && <PlanOverview canvasRef={canvasRef} nodes={displayNodes} selectedId={selectedId}
            zoom={canvasZoom} pan={displayPan} onPan={setCanvasPan} />}
        </div> : null}
      </section>
      {nodes.length > 0 && <aside ref={planningInspectorRef} className={styles.planningInspector} aria-label="Architecture details">
        {selectedNode && selectedNodeService ? <>
          <span className={styles.panelKicker}>{selectedNodeIsSourceLinked ? 'Imported AWS resource' : 'AWS service details'}</span>
          <PlanningServiceIcon service={selectedNodeService} />
          {!selectedNodeIsSourceLinked && <label className={styles.serviceTypeField}>
            <span>Service type</span>
            <select ref={serviceTypeSelectRef} value={selectedNode.serviceKey} onChange={(event) => changeSelectedNodeService(event.target.value)}>
              {categories.slice(1).map((category) => <optgroup key={category} label={category}>
                {PLANNING_SERVICES.filter((service) => service.category === category).map((service) => (
                  <option key={service.key} value={service.key}>{service.name}</option>
                ))}
              </optgroup>)}
            </select>
          </label>}
          <PlanningServiceNameField key={selectedNode.id} node={selectedNode} inputRef={serviceNameInputRef} onEdit={renameNode} />
          <p>{selectedServiceDetails?.[0] || 'AWS managed service selected for this architecture.'}</p>
          <div className={styles.realWorldUse}><span>Common use</span><p>{selectedServiceDetails?.[1] || 'Use this service as part of your planned AWS workload.'}</p></div>
          <dl>
            {selectedNode.terraformAddress ? <>
              <div><dt>Provenance</dt><dd>Imported from a Terraform plan</dd></div>
              <div><dt>Terraform address</dt><dd>{selectedNode.terraformAddress}</dd></div>
              <div><dt>Terraform resource type</dt><dd>{selectedNode.terraformResourceType}</dd></div>
            </> : selectedNode.provenance ? <><div><dt>Provenance</dt><dd>Imported from live topology</dd></div><div><dt>Original label</dt><dd>{selectedNode.originalResourceLabel}</dd></div><div><dt>Resource ID</dt><dd>{selectedNode.resourceId}</dd></div><div><dt>Live resource type</dt><dd>{selectedNode.liveResourceType}</dd></div><div><dt>Profile</dt><dd>{selectedNode.profile}</dd></div><div><dt>Region</dt><dd>{selectedNode.region}</dd></div>{selectedNode.liveResourceType === 'target_ip' && <div><dt>Availability Zone</dt><dd>{selectedNode.targetAvailabilityZone === undefined ? 'Not saved' : selectedNode.targetAvailabilityZone || 'Not reported'}</dd></div>}</> : null}
            <div><dt>Category</dt><dd>{selectedNodeService.category}</dd></div>
            <div><dt>Connections</dt><dd>{edges.filter((edge) => edge.source === selectedNode.id || edge.target === selectedNode.id).length}</dd></div>
          </dl>
          {selectedConnections.length ? <div className={styles.connectionList}><span>Connected relationships</span>{selectedConnections.map((edge) => {
            const otherNode = nodes.find((node) => node.id === (edge.source === selectedNode.id ? edge.target : edge.source));
            return <div key={edge.id} className={styles.connectionItem}><div><button type="button" className={styles.followConnection} disabled={!otherNode}
              onClick={() => focusPlanningNode(otherNode)} title={`Go to ${otherNode?.name || 'service'}`}>
              <small>{edge.source === selectedNode.id ? 'To' : 'From'}</small> {otherNode?.name || 'service'}
            </button><button type="button" onClick={() => removeEdge(edge.id)} aria-label={`Remove connection with ${otherNode?.name || 'service'}`} title="Remove connection"><Icon name="close" size={13} /></button></div><PlanningConnectionLabelField edge={edge} otherNodeName={otherNode?.name} onCommit={updateConnectionLabel} /></div>;
          })}</div> : null}
          <button className={styles.duplicateBtn} type="button" onClick={duplicateSelectedService}
            disabled={serviceLimitReached}
            title={serviceLimitReached ? 'Architecture service limit reached' : 'Create an unconnected copy on the canvas'}>
            <Icon name="layers" size={15} /> Duplicate service
          </button>
          <button className={styles.dangerBtn} type="button" onClick={() => removeNode(selectedNode.id)}><Icon name="trash" size={14} /> Remove service</button>
        </> : <div className={styles.plannerInspectorEmpty}><span><Icon name="grid" size={20} /></span><h2>Architecture details</h2><p>Select a service to edit its name and connections.</p></div>}
      </aside>}
    </div>
  </>;
}

export default function App() {
  const [pins, setPins] = useState(() => new Set());
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [focus, setFocus] = useState(null);
  const [analysisSelection, setAnalysisSelection] = useState(null);
  const [resultScope, setResultScope] = useState(null);
  const zoomLabelRef = useRef(null);
  const [readyGraph, setReadyGraph] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const searchInput = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const [layout, setLayout] = useState('reset');
  const originalLayout = useRef(null);
  const exportMenuRef = useRef(null);
  const inspectorRef = useRef(null);
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('awsome.theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [mode, setMode] = useState('live');
  const [profile, setProfile] = useState('default');
  const [region, setRegion] = useState('ap-southeast-2');
  const [additionalRegions, setAdditionalRegions] = useState([]);
  const [customRegion, setCustomRegion] = useState('');
  const [availableProfiles, setAvailableProfiles] = useState(['default']);
  const [availableRegions, setAvailableRegions] = useState([]);
  const [sourceHint, setSourceHint] = useState('');
  const [scanProgress, setScanProgress] = useState(null);
  const [savedScanPicker, setSavedScanPicker] = useState({ snapshots: [], query: '', selectedId: '' });
  const { snapshots, query: savedScanQuery } = savedScanPicker;
  const [currentSnapshotId, setCurrentSnapshotId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(() => window.awsomeMigrationWarning || '');
  const [scanPhase, setScanPhase] = useState(null);
  const loading = scanPhase !== null;
  const canCancelScan = scanPhase === 'scanning';
  const finishingScan = scanPhase === 'finishing';
  const [topologyStats, setTopologyStats] = useState(null);
  const [topologyGraph, setTopologyGraph] = useState(null);
  const [topologyContext, setTopologyContext] = useState(null);
  const [snapshotStale, setSnapshotStale] = useState(false);
  const [topologyWarnings, setTopologyWarnings] = useState([]);
  const [resourceCounts, setResourceCounts] = useState({});
  const [liveSearch, setLiveSearch] = useState('');
  const [selectedLiveTypes, setSelectedLiveTypes] = useState([]);
  const [selectedLiveRegions, setSelectedLiveRegions] = useState([]);
  const [unsupportedFilteredGraph, setUnsupportedFilteredGraph] = useState(null);
  const [liveView, setLiveView] = useState('canvas');
  const [retentionCount, setRetentionCount] = useState(20);
  const [snapshotAction, setSnapshotAction] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [selectedEdge, setSelectedEdge] = useState(null);
  const [hoveredResource, setHoveredResource] = useState(null);
  const [hoveredEdge, setHoveredEdge] = useState(null);
  const [inspectorWidth, setInspectorWidth] = useState(312);
  const [pendingPlanImport, setPendingPlanImport] = useState(null);
  const hasDesktop = Boolean(window.awsomeDesktop?.invoke);
  const planning = usePlanningDocument(PLANNING_SERVICES);
  const cyContainerRef = useRef(null);
  const workspaceRef = useRef(null);
  const inspectorResizeRef = useRef(null);
  const cyInstanceRef = useRef(null);
  const renderedGraphRef = useRef(null);
  const filteredGraphRef = useRef(null);
  const liveDragAutoPanRef = useRef(null);
  const liveGraphFitFrameRef = useRef(null);
  const scanRequestRef = useRef(null);
  const snapshotActionRef = useRef(false);
  const snapshotListRequestRef = useRef(0);
  const regionPickerRef = useRef(null);
  const planImportDialogRef = useRef(null);
  const comparisonHeadingRef = useRef(null);
  const compareButtonRef = useRef(null);
  const scanRegions = useMemo(() => normaliseScanRegions(region, additionalRegions), [region, additionalRegions]);
  const sourceBusy = loading || Boolean(snapshotAction);
  const isSample = topologyContext?.origin === 'sample';
  const displayedScan = !isSample && topologyContext && {
    ...topologyContext, id: currentSnapshotId, capturedAt: Date.parse(topologyContext.loadedAt), graph: topologyGraph
  };
  const { matches: visibleSnapshots, selected: selectedSavedScan } = useMemo(() => savedScanPickerResults(savedScanPicker), [savedScanPicker]);
  const comparisonIssue = savedScanComparisonIssue(selectedSavedScan, displayedScan);

  const refreshSnapshotList = useCallback(async (preferredId) => {
    const request = ++snapshotListRequestRef.current;
    const items = await window.awsomeDesktop.invoke('list_snapshots');
    if (request === snapshotListRequestRef.current && Array.isArray(items)) {
      setSavedScanPicker((picker) => updateSavedScanList(picker, items, preferredId));
    }
    return items;
  }, []);

  const runSnapshotAction = useCallback(async (name, action) => {
    if (scanRequestRef.current || snapshotActionRef.current) return;
    snapshotActionRef.current = true;
    setSnapshotAction(name);
    try {
      await action();
    } finally {
      snapshotActionRef.current = false;
      setSnapshotAction(null);
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('awsome.theme', theme);
    } catch {
      // Theme persistence is best effort when browser storage is unavailable.
    }
  }, [theme]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => cyInstanceRef.current?.resize());
    return () => window.cancelAnimationFrame(frame);
  }, [inspectorWidth]);

  useEffect(() => {
    if (mode !== 'live' || !workspaceRef.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width || window.matchMedia('(max-width: 760px)').matches) return;
      const available = Math.max(220, Math.min(720, entry.contentRect.width - 292));
      setInspectorWidth((current) => Math.min(current, available));
      cyInstanceRef.current?.resize();
    });
    observer.observe(workspaceRef.current);
    return () => observer.disconnect();
  }, [mode]);

  const stopLiveDragAutoPan = useCallback(() => {
    const state = liveDragAutoPanRef.current;
    if (state?.frameId != null) window.cancelAnimationFrame(state.frameId);
    liveDragAutoPanRef.current = null;
  }, []);

  const cancelLiveGraphFit = useCallback(() => {
    if (liveGraphFitFrameRef.current != null) {
      window.cancelAnimationFrame(liveGraphFitFrameRef.current);
      liveGraphFitFrameRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopLiveDragAutoPan();
      cancelLiveGraphFit();
      if (cyInstanceRef.current) cyInstanceRef.current.destroy();
    };
  }, [cancelLiveGraphFit, stopLiveDragAutoPan]);

  useEffect(() => {
    if (comparison?.manual) comparisonHeadingRef.current?.focus();
  }, [comparison]);

  useEffect(() => {
    const invoke = window.awsomeDesktop?.invoke;
    if (!invoke) return;
    invoke('list_profiles').then((names) => {
      if (Array.isArray(names) && names.length) setAvailableProfiles(names);
    }).catch(() => {});
    refreshSnapshotList().catch(() => {});
  }, [refreshSnapshotList]);

  useEffect(() => {
    const invoke = window.awsomeDesktop?.invoke;
    if (!invoke || !sourcesOpen) return;
    let cancelled = false;
    setAvailableRegions([]);
    setSourceHint('Checking enabled regions…');
    const timer = window.setTimeout(() => {
      invoke('list_regions', { profile }).then((names) => {
        if (cancelled) return;
        setAvailableRegions(Array.isArray(names) ? names : []);
        setSourceHint(names?.length ? `${names.length} enabled regions available` : 'Enter an AWS region');
      }).catch(() => {
        if (!cancelled) {
          setAvailableRegions([]);
          setSourceHint('Region lookup unavailable. You can still enter a region manually.');
        }
      });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [profile, sourcesOpen]);

  const destroyGraph = useCallback(() => {
    stopLiveDragAutoPan();
    cancelLiveGraphFit();
    setHoveredEdge(null);
    setHoveredResource(null);
    renderedGraphRef.current = null;
    if (cyInstanceRef.current) {
      cyInstanceRef.current.destroy();
      cyInstanceRef.current = null;
    }
  }, [cancelLiveGraphFit, stopLiveDragAutoPan]);

  const applyZoomedFit = useCallback(() => {
    const cy = cyInstanceRef.current;
    if (!cy) return;
    cy.resize();
    const visible = cy.elements(':visible');
    if (!visible.length) return;
    const bounds = visible.boundingBox({
      includeEdges: true,
      includeLabels: true,
      includeOverlays: false
    });
    const width = cy.width();
    const height = cy.height();
    const padding = Math.min(24, width / 8, height / 8);
    const controls = Math.min(50, height / 5);
    const zoom = Math.min(1.5, (width - 2 * padding) / bounds.w, (height - controls - 2 * padding) / bounds.h);
    if (zoom > 0 && zoom < cy.minZoom()) cy.minZoom(zoom);
    cy.viewport({
      zoom,
      pan: {
        x: width / 2 - (bounds.x1 + bounds.x2) * zoom / 2,
        y: (height - controls) / 2 - (bounds.y1 + bounds.y2) * zoom / 2
      }
    });
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(applyZoomedFit);
    return () => window.cancelAnimationFrame(frame);
  }, [sourcesOpen, collapsed, expanded, applyZoomedFit]);

  const adjustLiveZoom = useCallback((factor) => {
    const cy = cyInstanceRef.current;
    if (!cy) return false;
    const bounds = cyContainerRef.current?.getBoundingClientRect();
    const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor));
    cy.zoom({ level, renderedPosition: { x: (bounds?.width || 0) / 2, y: (bounds?.height || 0) / 2 } });
    return true;
  }, []);

  const inspectLiveNode = useCallback((node) => {
    setCollapsed(false);
    setComparison(null);
    setSelectedEdge(null);
    setSelectedNode({
      ...node,
      type: getLiveTopologyNodeType(node),
      resourceId: inventoryResourceId(node),
      region: liveNodeRegion(node),
      details: node.details && typeof node.details === 'object' ? node.details : {}
    });
  }, []);

  const renderGraph = useCallback(async (graph, isCurrent, sample, attempt = 0) => {
    if (!isCurrent()) return;
    if (!cyContainerRef.current) throw new Error('Graph container not available');
    const { clientWidth: width, clientHeight: height } = cyContainerRef.current;
    if (width === 0 || height === 0) {
      if (attempt >= 20) throw new Error('Graph canvas did not become visible');
      await new Promise((resolve) => setTimeout(resolve, 100));
      return renderGraph(graph, isCurrent, sample, attempt + 1);
    }
    const cytoscape = (await import('cytoscape')).default;
    if (!isCurrent()) return;
    const darkGraph = theme === 'dark';
    const graphColors = darkGraph
      ? {
          nodeBackground: '#22283c',
          nodeText: '#edf5ff',
          nodeBorder: '#414b68',
          edge: '#7784ae',
          edgeText: '#c5d7e8',
          edgeTextBackground: '#102033',
          edgeTextBorder: '#27435d'
        }
      : {
          nodeBackground: '#ffffff',
          nodeText: '#1b223c',
          nodeBorder: '#d3daea',
          edge: '#96a4c5',
          edgeText: '#53657a',
          edgeTextBackground: '#ffffff',
          edgeTextBorder: '#e2e8f0'
        };
    const previous = renderedGraphRef.current?.graph === graph && cyInstanceRef.current;
    const viewport = previous && { zoom: previous.zoom(), pan: { ...previous.pan() } };
    const cards = new Map(Object.entries(SERVICE_MAP).map(([type, service]) =>
      [type, topologyCard(type, service, darkGraph)]));
    cards.set('unknown', topologyCard('unknown', { heading: 'AWS Resource', fallbackColor: '#64748b' }, darkGraph));
    const nodes = Array.isArray(graph?.nodes) ? graph.nodes.map(node => toDisplayNode(node, cards)) : [];
    const edges = Array.isArray(graph?.edges) ? graph.edges.map(toDisplayEdge) : [];
    if (previous) {
      for (const element of [...nodes, ...edges]) {
        const existing = previous.getElementById(element.data.id);
        if (existing.isNode()) element.position = { ...existing.position() };
        element.selected = existing.selected();
      }
    }
    destroyGraph();
    const cy = cytoscape({
      container: cyContainerRef.current,
      pixelRatio: Math.min(2, Math.max(window.devicePixelRatio, width * height < 2100000 && nodes.length < 600 ? 2 : 1)),
      elements: { nodes, edges },
      style: [
        { selector: 'node', style: {
          shape: 'round-rectangle', width: 224, height: 76, 'corner-radius': 13,
          'background-color': graphColors.nodeBackground, 'background-image': 'data(icon)',
          'background-width': 224, 'background-height': 76, 'background-repeat': 'no-repeat',
          label: 'data(displayLabel)', color: graphColors.nodeText,
          'font-family': '"Inter Variable", Inter, sans-serif', 'font-size': 16, 'font-weight': 700,
          'text-halign': 'right', 'text-justification': 'left', 'text-valign': 'center',
          'text-margin-x': -153, 'text-margin-y': -10, 'text-wrap': 'ellipsis', 'text-max-width': 142,
          'border-color': graphColors.nodeBorder, 'border-width': 1.4, 'overlay-opacity': 0
        } },
        { selector: 'node.pinned', style: { 'border-color': darkGraph ? '#a5a0ff' : '#8c89fa', 'border-width': 2, 'border-style': 'dashed' } },
        { selector: 'node.hovered', style: { 'border-color': '#7775f0', 'border-width': 2.4 } },
        { selector: 'node.connected-node', style: { 'border-color': '#6964e2' } },
        { selector: 'node:selected', style: { 'border-color': darkGraph ? '#aca6ff' : '#5854e8', 'border-width': 2.6 } },
        { selector: 'edge', style: {
          width: 2, 'line-color': graphColors.edge, 'target-arrow-color': graphColors.edge,
          'target-arrow-shape': 'triangle', 'arrow-scale': 1.2, 'control-point-step-size': 36,
          'curve-style': sample ? 'round-taxi' : 'bezier', 'taxi-direction': 'vertical',
          'taxi-turn': '50%', 'taxi-radius': 20, label: 'data(visibleLabel)', color: graphColors.edgeText,
          'font-family': '"Inter Variable", Inter, sans-serif', 'font-size': 13, 'font-weight': 600,
          'text-margin-y': -10, 'text-background-color': graphColors.edgeTextBackground,
          'text-background-opacity': 0.92, 'text-background-padding': 3, 'text-border-color': graphColors.edgeTextBorder,
          'text-border-width': 0.5, 'text-border-opacity': 0.9, 'overlay-opacity': 0
        } },
        { selector: 'edge.horizontal', style: { 'curve-style': 'round-taxi', 'taxi-direction': 'horizontal' } },
        { selector: 'edge.vertical', style: { 'curve-style': 'round-taxi', 'taxi-direction': 'vertical' } },
        { selector: 'edge.grid', style: { 'curve-style': 'bezier' } },
        { selector: 'edge.no-caption', style: { label: '' } },
        { selector: 'edge.connected-hover, edge:selected', style: { width: 2.8, 'line-color': '#7775f0', 'target-arrow-color': '#7775f0' } }
      ],
      layout: sample || previous ? { name: 'preset', fit: false } : {
        name: 'breadthfirst', directed: true, animate: false, fit: false, spacingFactor: 1.2,
        // Breadthfirst uses the larger node dimension for both axes. Cards
        // are wide, so bring rows closer while leaving room for edge labels.
        transform: (_, { x, y }) => ({ x, y: y * 0.62 })
      },
      minZoom: 0.3,
      maxZoom: 6,
      userZoomingEnabled: true,
      panningEnabled: true,
      userPanningEnabled: true
    });
    cyInstanceRef.current = cy;
    if (!previous) {
      originalLayout.current = new Map(cy.nodes().map(node => [node.id(), { ...node.position() }]));
    }
    // Wheel zoom fires continuously. Update only the readout, not all inventory rows.
    cy.on('zoom', () => {
      if (zoomLabelRef.current) zoomLabelRef.current.textContent = Math.round(cy.zoom() * 100) + '%';
    });
    const visibleIds = new Set((filteredGraphRef.current?.nodes || []).map((node) => node.data.id));
    const visibleEdgeIds = new Set((filteredGraphRef.current?.edges || []).map((edge) => edge.data.id));
    cy.batch(() => {
      cy.nodes().forEach((node) => { if (!visibleIds.has(node.id())) node.hide(); });
      cy.edges().forEach((edge) => { if (!visibleEdgeIds.has(edge.id())) edge.hide(); });
    });
    const labelContext = document.createElement('canvas').getContext('2d');
    if (labelContext) labelContext.font = '600 13px "Inter Variable", Inter, sans-serif';
    const updateVisibleEdgeLabels = (candidateEdges = cy.edges()) => {
      cy.batch(() => candidateEdges.forEach((edge) => {
        const source = edge.sourceEndpoint();
        const target = edge.targetEndpoint();
        if (!source || !target) return;
        const distance = Math.hypot(target.x - source.x, target.y - source.y);
        const caption = edge.data('displayLabel');
        const width = labelContext?.measureText(caption).width ?? caption.length * 7;
        const verticalGap = Math.abs(target.y - source.y);
        const visibleLabel = (verticalGap > 64 || canShowLiveEdgeLabel(distance, width)) ? caption : '';
        if (edge.data('visibleLabel') !== visibleLabel) edge.data('visibleLabel', visibleLabel);
      }));
    };
    updateVisibleEdgeLabels();
    cy.on('position', 'node', (event) => updateVisibleEdgeLabels(event.target.connectedEdges()));
    if (viewport) {
      if (viewport.zoom < cy.minZoom()) cy.minZoom(viewport.zoom);
      cy.viewport(viewport);
    } else {
      applyZoomedFit();
      liveGraphFitFrameRef.current = window.requestAnimationFrame(() => {
        liveGraphFitFrameRef.current = null;
        if (cyInstanceRef.current === cy && !cy.destroyed()) applyZoomedFit();
      });
    }
    const liveCanvasElement = cyContainerRef.current;
    const stopLiveCanvasPanning = () => liveCanvasElement?.classList.remove(styles.cyPanning);

    cy.on('mousedown', (event) => {
      if (event.target === cy) liveCanvasElement?.classList.add(styles.cyPanning);
    });
    cy.on('mouseup tapend', stopLiveCanvasPanning);
    window.addEventListener('pointerup', stopLiveCanvasPanning, true);
    cy.one('destroy', () => {
      stopLiveCanvasPanning();
      window.removeEventListener('pointerup', stopLiveCanvasPanning, true);
    });

    const beginLiveDragAutoPan = (event) => {
      stopLiveDragAutoPan();
      const state = {
        cy,
        pointer: event.renderedPosition || event.target.renderedPosition(),
        frameId: null,
        lastFrameTime: null
      };
      liveDragAutoPanRef.current = state;

      const tick = (frameTime) => {
        if (liveDragAutoPanRef.current !== state || cy.destroyed()) return;
        const container = cyContainerRef.current;
        if (!container) {
          stopLiveDragAutoPan();
          return;
        }

        const velocity = getLiveCanvasAutoPanDelta(state.pointer, {
          width: container.clientWidth,
          height: container.clientHeight
        });
        const elapsedSeconds = state.lastFrameTime == null
          ? 1 / 60
          : Math.min(0.05, Math.max(0, (frameTime - state.lastFrameTime) / 1000));
        state.lastFrameTime = frameTime;
        const delta = {
          x: velocity.x * elapsedSeconds,
          y: velocity.y * elapsedSeconds
        };
        if (delta.x !== 0 || delta.y !== 0) {
          const zoom = cy.zoom();
          const grabbedNodes = cy.nodes(':grabbed');
          cy.panBy(delta);
          grabbedNodes.forEach((node) => {
            const position = node.position();
            node.position({
              x: position.x - delta.x / zoom,
              y: position.y - delta.y / zoom
            });
          });
        }
        state.frameId = window.requestAnimationFrame(tick);
      };

      state.frameId = window.requestAnimationFrame(tick);
    };

    cy.on('grab', 'node', beginLiveDragAutoPan);
    cy.on('drag', 'node', (event) => {
      const state = liveDragAutoPanRef.current;
      if (state?.cy === cy && event.renderedPosition) state.pointer = event.renderedPosition;
    });
    cy.on('free', 'node', stopLiveDragAutoPan);
    cy.on('mouseover', 'node', (event) => {
      const node = event.target;
      cy.elements('.connected-hover').removeClass('connected-hover');
      cy.elements('.connected-node').removeClass('connected-node');
      if (!sample) setHoveredResource({ name: node.data('label'), resourceId: inventoryResourceId(node.data()) });
      node.addClass('hovered');
      node.connectedEdges().addClass('connected-hover');
      node.connectedEdges().connectedNodes().addClass('connected-node');
    });
    cy.on('mouseout', 'node', (event) => {
      setHoveredResource(null);
      event.target.removeClass('hovered');
      cy.elements('.connected-hover').removeClass('connected-hover');
      cy.elements('.connected-node').removeClass('connected-node');
    });
    cy.on('mouseover', 'edge', (event) => {
      event.target.addClass('connected-hover');
      setHoveredEdge({ id: event.target.id(), label: event.target.data('fullLabel') });
    });
    cy.on('mouseout', 'edge', (event) => {
      event.target.removeClass('connected-hover');
      setHoveredEdge((current) => current?.id === event.target.id() ? null : current);
    });
    cy.on('tap', 'node', (event) => inspectLiveNode(event.target.data()));
    cy.on('tap', 'edge', (event) => {
      const edge = event.target;
      setCollapsed(false);
      setComparison(null);
      setSelectedNode(null);
      setSelectedEdge({
        id: edge.id(),
        label: edge.data('fullLabel'),
        source: edge.source().data('label') || inventoryResourceId(edge.source().data()),
        target: edge.target().data('label') || inventoryResourceId(edge.target().data())
      });
    });
    cy.on('tap', (event) => {
      if (event.target === cy) {
        setSelectedNode(null);
        setSelectedEdge(null);
      }
    });
    setReadyGraph(graph);
    renderedGraphRef.current = { graph, theme, container: cyContainerRef.current };
  }, [applyZoomedFit, destroyGraph, inspectLiveNode, stopLiveDragAutoPan, theme]);

  useEffect(() => {
    const cy = cyInstanceRef.current;
    if (!readyGraph || !cy || cy.destroyed()) return;
    cy.batch(() => {
      cy.edges().toggleClass('no-caption', !showLabels);
      cy.edges().removeClass('horizontal vertical grid');
      if (layout !== 'reset') cy.edges().addClass(layout);
    });
  }, [readyGraph, layout, showLabels]);

  useEffect(() => {
    const cy = cyInstanceRef.current;
    if (!readyGraph || !cy || cy.destroyed()) return;
    cy.batch(() => cy.nodes().forEach(node => { node.toggleClass('pinned', pins.has(node.id())); }));
  }, [readyGraph, pins]);

  function arrangeTopology(nextLayout) {
    const cy = cyInstanceRef.current;
    if (!cy || cy.destroyed() || readyGraph !== topologyGraph) return;
    let positions = originalLayout.current;
    if (nextLayout !== 'reset') {
      const nodes = topologyGraph.nodes.map(({ data }) => ({ id: data.id, width: 224, height: 76 }));
      const arranged = arrangeGraph(nodes, topologyGraph.edges.map(edge => edge.data), nextLayout);
      positions = new Map(arranged.map(node => [node.id, { x: node.x + 112, y: node.y + 38 }]));
    }
    cy.nodes().positions(node => positions.get(node.id()));
    setLayout(nextLayout);
    window.requestAnimationFrame(applyZoomedFit);
  }

  const focusIds = useMemo(() => focus && neighborhoodIds(topologyGraph, focus.id, focus.hops), [focus, topologyGraph]);
  const includedIds = pinnedOnly ? pins : focusIds || resultScope?.ids;
  const counts = useMemo(() => topologyGraph && connectionCounts(topologyGraph), [topologyGraph]);
  const filteredTopologyGraph = useMemo(
    () => filterLiveTopologyGraph(topologyGraph, { query: liveSearch, selectedTypes: selectedLiveTypes, selectedRegions: selectedLiveRegions, includedIds, services: SERVICE_MAP, edgeIds: resultScope?.edgeIds }),
    [liveSearch, selectedLiveTypes, selectedLiveRegions, topologyGraph, includedIds, resultScope]
  );
  filteredGraphRef.current = filteredTopologyGraph;
  const hasLiveFilters = Boolean(includedIds || liveSearch.trim() || selectedLiveTypes.length || selectedLiveRegions.length);
  const analysisActive = liveView === 'analysis' && Boolean(topologyGraph);
  const inventoryActive = liveView === 'inventory' && Boolean(topologyGraph);
  const inventoryRows = useMemo(
    () => resourceInventoryRows(filteredTopologyGraph.nodes, topologyContext, SERVICE_MAP),
    [filteredTopologyGraph, topologyContext]
  );

  const inspectInventoryResource = ({ graphId, id, region }) => {
    const resource = filteredTopologyGraph.nodes.find(({ data }) => data.id === graphId);
    if (!resource) return;
    inspectLiveNode({ ...resource.data, resourceId: id, region });
    const cy = cyInstanceRef.current;
    const node = cy?.getElementById(graphId);
    if (node?.length) {
      cy.elements(':selected').unselect();
      node.select();
      cy.stop().center(node);
    }
  };

  useEffect(() => {
    if (mode !== 'live' || !topologyGraph) return undefined;
    const rendered = renderedGraphRef.current;
    if (rendered?.graph === topologyGraph && rendered.theme === theme && rendered.container === cyContainerRef.current && !cyInstanceRef.current?.destroyed()) {
      const frame = window.requestAnimationFrame(() => cyInstanceRef.current?.resize());
      return () => window.cancelAnimationFrame(frame);
    }
    let cancelled = false;
    setReadyGraph(null);
    const renderTimer = window.setTimeout(() => {
      renderGraph(topologyGraph, () => !cancelled, isSample).catch((error) => {
        if (!cancelled) setError(`Could not draw topology: ${error?.message || error}`);
      });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(renderTimer); };
  }, [mode, renderGraph, theme, topologyGraph, isSample]);

  useEffect(() => {
    const cy = cyInstanceRef.current;
    if (!cy || cy.destroyed()) return;
    setHoveredResource(null);
    setHoveredEdge(null);
    cy.elements('.hovered, .connected-node, .connected-hover').removeClass('hovered connected-node connected-hover');
    const nodeIds = new Set(filteredTopologyGraph.nodes.map((node) => node.data.id));
    const edgeIds = new Set(filteredTopologyGraph.edges.map((edge) => edge.data.id));
    cy.batch(() => {
      cy.nodes().forEach((node) => nodeIds.has(node.id()) ? node.show() : node.hide());
      cy.edges().forEach((edge) => edgeIds.has(edge.id()) ? edge.show() : edge.hide());
    });
  }, [filteredTopologyGraph]);

  // Ordinary text/type filters keep the user's viewport. Changing scope fits
  // the new neighborhood or shortlist, including when returning to all nodes.
  const previousScope = useRef(null);
  useEffect(() => {
    if (previousScope.current !== includedIds) {
      previousScope.current = includedIds;
      if (mode === 'live' && topologyGraph) applyZoomedFit();
    }
  }, [includedIds, mode, topologyGraph, applyZoomedFit]);

  useEffect(() => {
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
  }, [selectedNode?.id, selectedEdge?.id, comparison]);

  const focusFirstResult = useCallback(() => {
    const cy = cyInstanceRef.current;
    const firstId = filteredGraphRef.current?.nodes?.[0]?.data?.id;
    const node = firstId && cy?.getElementById(firstId);
    if (!node?.length) return;
    cy.animate({ center: { eles: node } }, { duration: 220 });
  }, []);

  useEffect(() => {
    const handleShortcut = (event) => {
      if (mode !== 'live' || liveView !== 'canvas' || document.querySelector('dialog[open]') || event.defaultPrevented || event.isComposing) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return;
      const direction = getKeyboardZoomDirection(event);
      if (direction > 0 && adjustLiveZoom(1.18)) event.preventDefault();
      if (direction < 0 && adjustLiveZoom(1 / 1.18)) event.preventDefault();
      if (event.key === '0' && cyInstanceRef.current) {
        event.preventDefault();
        applyZoomedFit();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [adjustLiveZoom, applyZoomedFit, liveView, mode]);

  const showTopology = useCallback((graph, context, snapshotId = '') => {
    setTopologyGraph(graph);
    setAnalysisSelection(null);
    setSourcesOpen(false);
    setCollapsed(false);
    setExpanded(false);
    setShowLabels(context.origin !== 'sample');
    setLayout('reset');
    setPins(new Set());
    setPinnedOnly(false);
    setFocus(null);
    setResultScope(null);
    const warnings = Array.isArray(graph?.warnings)
      ? graph.warnings.filter((warning) => typeof warning === 'string' && warning.trim())
      : [];
    setTopologyWarnings(warnings);
    setTopologyContext(context);
    setSnapshotStale(false);
    setCurrentSnapshotId(snapshotId);
    setSelectedNode(null);
    setSelectedEdge(null);
    setLiveSearch('');
    setSelectedLiveTypes([]);
    setSelectedLiveRegions([]);
    setUnsupportedFilteredGraph(null);
    const nodes = Array.isArray(graph?.nodes) ? graph.nodes.length : 0;
    const edges = Array.isArray(graph?.edges) ? graph.edges.length : 0;
    const counts = (Array.isArray(graph?.nodes) ? graph.nodes : []).reduce((result, node) => {
      const type = getLiveTopologyNodeType(node);
      if (type) result[type] = (result[type] || 0) + 1;
      return result;
    }, {});
    setTopologyStats({ nodes, edges });
    setResourceCounts(counts);
    return { nodes, edges, warnings };
  }, []);

  const openSample = useCallback((id) => {
    const { graph, context } = sampleTopology(id);
    showTopology(graph, context);
    setLiveView('canvas');
    setComparison(null);
    setStatus('');
  }, [showTopology]);

  useEffect(() => {
    openSample();
  }, [openSample]);

  const fetchTopology = useCallback(async () => {
    if (scanRequestRef.current || snapshotActionRef.current) return;
    const invoke = window.awsomeDesktop?.invoke;
    if (!invoke) {
      setError('Open the awsome desktop app to scan AWS.');
      return;
    }
    if (!scanRegions.length) {
      setError('Choose at least one AWS region before scanning.');
      return;
    }
    if (regionPickerRef.current) regionPickerRef.current.open = false;
    setError('');
    setScanPhase('scanning');
    setSelectedNode(null);
    setSelectedEdge(null);
    setComparison(null);
    setStatus('Scanning AWS…');
    const requestId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    const request = { id: requestId, fetching: true, cancelling: false };
    scanRequestRef.current = request;
    let progressTimer;
    try {
      progressTimer = window.setInterval(() => {
        invoke('get_scan_progress').then((progress) => {
          if (request.fetching && scanRequestRef.current === request && progress?.requestId === requestId) setScanProgress(progress);
        }).catch(() => {});
      }, 300);
      const scanProfile = profile.trim() || 'default';
      const graph = await invoke('fetch_topology', { profile: scanProfile, regions: scanRegions, requestId });
      request.fetching = false;
      window.clearInterval(progressTimer);
      setScanPhase('finishing');
      setStatus('Saving topology on this device…');
      const context = { profile: scanProfile, region: scanRegions.join(', '), regions: scanRegions, loadedAt: new Date().toISOString(), origin: 'aws' };
      const { nodes, edges, warnings } = showTopology(graph, context);
      let earlierScans = snapshots;
      try {
        const items = await invoke('list_snapshots');
        if (Array.isArray(items)) earlierScans = items;
      } catch { /* Use the list already shown in the picker. */ }
      const previous = earlierScans.find((item) => sameScanSource(item.profile, graphRegions(null, item.region), context.profile, scanRegions));
      let saved;
      try {
        saved = await invoke('save_snapshot', { profile: context.profile, region: context.region, graph });
      } catch (saveError) {
        setStatus(`Topology loaded, but could not save snapshot: ${saveError?.message || saveError}`);
        return;
      }
      const capturedAt = Number(saved.capturedAt);
      setTopologyContext({ ...context, loadedAt: new Date(capturedAt).toISOString() });
      setCurrentSnapshotId(saved.id);
      const followUpErrors = [];
      try { await refreshSnapshotList(saved.id); } catch (err) {
        followUpErrors.push(`Could not refresh the saved scans list: ${err?.message || err}`);
      }
      if (previous) {
        try {
          const baseline = await invoke('load_snapshot', { id: previous.id });
          const current = { ...saved, graph, capturedAt };
          const issue = savedScanComparisonIssue(baseline, current);
          if (issue) throw new Error(issue);
          setLiveView(view => view === 'analysis' ? 'canvas' : view);
          setCollapsed(false);
          setComparison(buildSnapshotComparison(baseline, current));
        } catch (err) {
          followUpErrors.push(`Could not compare with the previous scan: ${err?.message || err}`);
        }
      }
      if (followUpErrors.length) setError(`The topology was saved. ${followUpErrors.join(' ')}`);
      setStatus(warnings.length
        ? `Topology loaded with ${warnings.length} warning${warnings.length === 1 ? '' : 's'}: ${nodes} resources, ${edges} connection${edges === 1 ? '' : 's'}.`
        : `Topology loaded successfully: ${nodes} resources, ${edges} connection${edges === 1 ? '' : 's'}.`);
    } catch (err) {
      const message = err?.message || String(err);
      if (message === 'Scan cancelled') {
        setStatus(topologyGraph ? 'Scan cancelled. Previous topology remains visible.' : 'Scan cancelled.');
      } else {
        setSnapshotStale(Boolean(topologyGraph) && !isSample);
        setError(`Failed to load topology: ${message}`);
        setStatus(isSample ? 'The offline sample remains visible.' : topologyGraph
          ? 'Failed to load topology. The previous snapshot remains visible.'
          : 'Failed to load topology. Review error details above.');
      }
    } finally {
      window.clearInterval(progressTimer);
      scanRequestRef.current = null;
      setScanProgress(null);
      setScanPhase(null);
    }
  }, [profile, refreshSnapshotList, scanRegions, showTopology, snapshots, topologyGraph, isSample]);

  const cancelTopologyScan = useCallback(async () => {
    const request = scanRequestRef.current;
    if (!request?.fetching || request.cancelling) return;
    request.cancelling = true;
    setScanPhase('cancelling');
    setStatus('Cancelling scan…');
    try {
      if (await window.awsomeDesktop.invoke('cancel_scan', { requestId: request.id })) return;
    } catch { /* The companion may have stopped while handling the request. */ }
    if (scanRequestRef.current === request && request.fetching) {
      request.cancelling = false;
      setScanPhase('scanning');
      setStatus('Cancellation was not confirmed. You can try again.');
    }
  }, []);

  const openSavedSnapshot = useCallback(async () => {
    if (!selectedSavedScan || selectedSavedScan.id === currentSnapshotId) return;
    setError('');
    setStatus('Opening saved scan…');
    try {
      const saved = await window.awsomeDesktop.invoke('load_snapshot', { id: selectedSavedScan.id });
      const regions = graphRegions(saved.graph, saved.region);
      const context = { profile: saved.profile, region: regions.join(', '), regions, loadedAt: new Date(Number(saved.capturedAt)).toISOString(), origin: 'saved' };
      const { nodes, edges } = showTopology(saved.graph, context, saved.id);
      setComparison(null);
      setStatus(`Opened saved scan: ${nodes} resource${nodes === 1 ? '' : 's'}, ${edges} connection${edges === 1 ? '' : 's'}.`);
    } catch (err) {
      setStatus('');
      setError(`Could not open saved scan: ${err?.message || err}`);
    }
  }, [currentSnapshotId, selectedSavedScan, showTopology]);

  const compareSavedSnapshot = async () => {
    if (!selectedSavedScan || comparisonIssue) return;
    setError('');
    try {
      const selected = await window.awsomeDesktop.invoke('load_snapshot', { id: selectedSavedScan.id });
      const issue = savedScanComparisonIssue(selected, displayedScan);
      if (issue) throw new Error(issue);
      setLiveView(view => view === 'analysis' ? 'canvas' : view);
      setCollapsed(false);
      setComparison({ ...buildSnapshotComparison(selected, displayedScan), manual: true });
    } catch (err) { setError(`Could not compare scans: ${err?.message || err}`); }
  };

  const applySnapshotRemoval = useCallback(async (removedIds, message) => {
    const ids = new Set(removedIds);
    setSavedScanPicker((picker) => updateSavedScanList(picker, picker.snapshots.filter((item) => !ids.has(item.id))));
    setCurrentSnapshotId((id) => ids.has(id) ? '' : id);
    setComparison(null);
    setError('');
    setStatus(message);
    try {
      await refreshSnapshotList();
    } catch (err) {
      setError(`${message} Could not refresh the saved scans list: ${err?.message || err}`);
    }
  }, [refreshSnapshotList]);

  const deleteSavedSnapshot = useCallback(async () => {
    if (!selectedSavedScan) return;
    const { id, profile, region, capturedAt } = selectedSavedScan;
    const message = `Delete this saved scan from this device?\n\n${profile} / ${region}\n${formatSavedScanTime(capturedAt)}\nScan ID: ${id}\n\nThis cannot be undone.`;
    if (!window.confirm(message)) return;
    try {
      await window.awsomeDesktop.invoke('delete_snapshot', { id });
      await applySnapshotRemoval([id], 'Saved snapshot deleted.');
    } catch (err) { setError(`Could not delete snapshot: ${err?.message || err}`); }
  }, [applySnapshotRemoval, selectedSavedScan]);

  const pruneSavedSnapshots = useCallback(async () => {
    setError('');
    try {
      const invoke = window.awsomeDesktop.invoke;
      const expected = await invoke('preview_prune_snapshots', { keepPerSource: retentionCount });
      if (!expected.length) {
        setStatus('No older saved scans need cleanup.');
        return;
      }
      const candidates = expected.map((item) => `${item.profile} / ${item.region} · ${new Date(Number(item.capturedAt)).toLocaleString()} · ${item.id}`).join('\n');
      const message = `Keep the newest ${retentionCount} scans per profile and region set?\n\nDelete these ${expected.length} saved scans from this device:\n${candidates}\n\nThis cannot be undone.`;
      if (!window.confirm(message)) return;
      const removed = await invoke('prune_snapshots', { keepPerSource: retentionCount, expected });
      await applySnapshotRemoval(expected.map((item) => item.id), `Removed ${removed} older saved scan${removed === 1 ? '' : 's'}.`);
    } catch (err) { setError(`Could not clean up scans: ${err?.message || err}`); }
  }, [applySnapshotRemoval, retentionCount]);

  const switchMode = useCallback((nextMode) => {
    if (nextMode === mode) return;
    setExpanded(false);
    startTransition(() => setMode(nextMode));
  }, [mode]);

  const applyLivePlan = useCallback((graph, resetViewport) => {
    let valid;
    try {
      valid = normalizePlanningDocument({ ...planning.planningDocument, ...graph }, PLANNING_SERVICES);
    } catch (error) {
      setError(`Could not import this topology into Planning: ${error.message}`);
      return;
    }
    planning.setNodes(valid.nodes);
    planning.setEdges(valid.edges);
    if (resetViewport) {
      planning.setCanvasZoom(DEFAULT_PLANNING_ZOOM);
      planning.setCanvasPan({ x: 0, y: 0 });
    }
    switchMode('planning');
  }, [planning, switchMode]);

  const openTopologyInPlanning = useCallback((scope, pathGraph) => {
    const graph = scope === 'full' ? topologyGraph : scope === 'filtered' ? filteredTopologyGraph : pathGraph;
    if (!graph?.nodes.length || !topologyContext) return;
    const importedPlan = convertLiveTopologyToPlan(graph, topologyContext);
    if (!importedPlan.nodes.length) {
      if (scope === 'filtered') setUnsupportedFilteredGraph(graph);
      else setError('This scan has no resources that can be imported into the planner.');
      return;
    }
    setUnsupportedFilteredGraph(null);
    const current = planning.planningDocument;
    const saved = planning.lastSavedAt || planning.librarySummaries.some((summary) => summary.id === current.id);
    if (saved || hasPlanningWork(current)) {
      setPendingPlanImport({
        graph: importedPlan,
        name: `${scope === 'filtered' ? 'Filtered AWS topology' : 'AWS topology'} · ${new Date(topologyContext.loadedAt).toLocaleString()} · ${topologyContext.profile} · ${topologyContext.region}`,
        destination: current.name,
        scope,
        warnAboutHiddenResources: scope === 'full' && hasLiveFilters
      });
      return;
    }
    applyLivePlan(importedPlan, true);
  }, [planning, applyLivePlan, filteredTopologyGraph, hasLiveFilters, topologyContext, topologyGraph]);

  const finishPlanImport = useCallback((choice) => {
    if (!pendingPlanImport) return;
    planImportDialogRef.current?.close();
    setPendingPlanImport(null);
    const { graph, name } = pendingPlanImport;
    if (choice === 'replace') applyLivePlan(graph, true);
    if (choice === 'append') {
      applyLivePlan(mergePlanningGraphs(planning.planningDocument, graph), false);
    }
    if (choice === 'new') {
      try {
        planning.createArchitectureFromGraph(graph, name);
        setError('');
        switchMode('planning');
      } catch (error) {
        setError(`Could not create an architecture from this topology: ${error.message}`);
      }
    }
  }, [pendingPlanImport, planning, applyLivePlan, switchMode]);

  useEffect(() => {
    const dialog = planImportDialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, [pendingPlanImport]);

  const selectedService = selectedNode ? SERVICE_MAP[selectedNode.type] || { heading: 'AWS Resource', fallbackColor: '#6b8fca' } : null;

  const selectedNodeHidden = selectedNode && !filteredTopologyGraph.nodes.some((node) => node.data.id === selectedNode.id);
  const selectedEdgeHidden = selectedEdge && !filteredTopologyGraph.edges.some((edge) => edge.data.id === selectedEdge.id);
  const topologyRegions = graphRegions(topologyGraph, topologyContext?.region);
  const toggleAdditionalRegion = (name) => {
    setAdditionalRegions((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  };
  const addCustomRegion = () => {
    const name = customRegion.trim().toLowerCase();
    if (name && name !== region.trim().toLowerCase() && !additionalRegions.includes(name)) setAdditionalRegions((current) => [...current, name]);
    setCustomRegion('');
  };
  const toggleLiveResourceType = (type) => {
    setSelectedLiveTypes((current) => current.includes(type)
      ? current.filter((selected) => selected !== type)
      : [...current, type]);
  };
  const download = (blob, filename) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    if (exportMenuRef.current) exportMenuRef.current.open = false;
  };

  const exportImage = async () => {
    setExporting(true);
    try {
      const blob = await topologyPng(cyInstanceRef.current, { dark: theme === 'dark', sample: isSample, filtered: hasLiveFilters });
      download(blob, isSample ? 'awsome-sample-topology.png' : 'awsome-topology.png');
    } catch (err) {
      setError(`Could not export PNG: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  const exportVisibleResources = () => {
    const blob = new Blob(['\uFEFF', resourceInventoryCsv(inventoryRows)], { type: 'text/csv;charset=utf-8' });
    download(blob, 'awsome-resource-inventory.csv');
  };

  const exportRelationships = () => {
    const csv = relationshipCsv(inventoryRows, filteredTopologyGraph.edges, edge => toDisplayEdge(edge).data.fullLabel);
    download(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'awsome-connections.csv');
  };

  const clearLiveFilters = () => {
    setLiveSearch('');
    setSelectedLiveTypes([]);
    setSelectedLiveRegions([]);
    setFocus(null);
    setResultScope(null);
    setPinnedOnly(false);
  };

  const analyze = (view, start = selectedNode?.id, end) => {
    const exampleEnd = topologyContext?.example === 'regional' ? 4 : topologyGraph.nodes.length - 1;
    setAnalysisSelection({
      view,
      start: start || (isSample ? topologyGraph.nodes[0].data.id : ''),
      end: end || (!start && isSample && view === 'path' ? topologyGraph.nodes[exampleEnd].data.id : '')
    });
    goToView('analysis');
  };

  const showResult = (name, ids, edges) => {
    clearLiveFilters();
    closeSelection();
    setComparison(null);
    setResultScope({ name, ids: new Set(ids), edgeIds: edges && new Set(edges.map(edge => edge.data.id)) });
    setLiveView('canvas');
  };

  const togglePin = (id) => {
    const next = new Set(pins);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPins(next);
  };

  const focusResource = (resource, hops) => {
    clearLiveFilters();
    setFocus({ id: resource.id, name: resource.label || resource.resourceId, hops });
    setLiveView('canvas');
  };

  const revealPin = (data) => {
    if (!filteredTopologyGraph.nodes.some(node => node.data.id === data.id)) clearLiveFilters();
    setLiveView('canvas');
    inspectLiveNode(data);
    const cy = cyInstanceRef.current;
    if (cy) {
      cy.elements(':selected').unselect();
      const node = cy.getElementById(data.id);
      node.select();
      window.requestAnimationFrame(() => {
        if (!cy.destroyed()) cy.stop().center(node);
      });
    }
  };

  const closeSelection = () => {
    setSelectedEdge(null);
    setSelectedNode(null);
    cyInstanceRef.current?.elements(':selected').unselect();
  };

  const maxInspectorWidth = () => Math.max(220, Math.min(720, (workspaceRef.current?.clientWidth || 1012) - 292));
  const beginInspectorResize = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    inspectorResizeRef.current = { pointerId: event.pointerId, handle: event.currentTarget, startX: event.clientX, startWidth: inspectorWidth, maxWidth: maxInspectorWidth(), width: inspectorWidth, frame: null };
  };
  const moveInspectorResize = (event) => {
    const resize = inspectorResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    resize.width = Math.max(220, Math.min(resize.maxWidth, resize.startWidth + resize.startX - event.clientX));
    if (resize.frame == null) {
      resize.frame = window.requestAnimationFrame(() => {
        workspaceRef.current?.style.setProperty('--inspector-width', `${resize.width}px`);
        resize.handle.setAttribute('aria-valuenow', String(Math.round(resize.width)));
        resize.frame = null;
      });
    }
  };
  const endInspectorResize = (event) => {
    const resize = inspectorResizeRef.current;
    if (!resize || resize.pointerId !== event.pointerId) return;
    if (resize.frame != null) window.cancelAnimationFrame(resize.frame);
    workspaceRef.current?.style.setProperty('--inspector-width', `${resize.width}px`);
    resize.handle.setAttribute('aria-valuenow', String(Math.round(resize.width)));
    inspectorResizeRef.current = null;
    setInspectorWidth(resize.width);
  };
  const resizeInspectorByKeyboard = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setInspectorWidth((current) => Math.max(220, Math.min(maxInspectorWidth(), current + (event.key === 'ArrowLeft' ? 20 : -20))));
  };

  const toggleTheme = () => setTheme(current => current === 'dark' ? 'light' : 'dark');
  const goToView = view => {
    setExpanded(false);
    setMode('live');
    setLiveView(view);
  };

  useEffect(() => {
    function shortcut(event) {
      if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandsOpen(true);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,select,[contenteditable]')) return;
      if (mode !== 'live') return;
      if (event.key === '/' && searchInput.current) {
        event.preventDefault();
        searchInput.current.select();
      }
      if (event.key === 'Escape' && !document.querySelector('details[open]')) {
        if (expanded) { setExpanded(false); return; }
        setSelectedNode(null);
        setSelectedEdge(null);
        cyInstanceRef.current?.elements(':selected').unselect();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [mode, expanded]);

  const actions = commandsOpen && [
    { title: 'Open topology canvas', icon: 'network', run: () => goToView('canvas') },
    { title: 'Browse resource inventory', icon: 'list', run: () => goToView('inventory') },
    { title: 'Analyze topology', icon: 'route', run: () => analyze('path') },
    { title: 'Connection groups', icon: 'network', run: () => analyze('groups') },
    { title: 'Compare resources', icon: 'compare', run: () => analyze('compare') },
    { title: 'Simulate removal', icon: 'layers', run: () => analyze('removal') },
    { title: 'Review plan coverage', icon: 'chart', run: () => analyze('plan') },
    { title: 'Open architecture planner', icon: 'grid', run: () => switchMode('planning') },
    ...(hasDesktop && !sourceBusy ? [{ title: 'AWS profiles and saved scans', icon: 'cloud', run: () => {
      goToView('canvas');
      setSourcesOpen(true);
    } }] : []),
    ...(mode === 'live' && !analysisActive ? [
      { title: 'Find a resource', icon: 'search', shortcut: '/', run: () => searchInput.current?.select() },
      ...(liveView === 'canvas' ? [{ title: 'Fit topology to view', icon: 'fit', shortcut: '0', run: applyZoomedFit }] : []),
      ...(hasLiveFilters ? [{ title: 'Clear filters', icon: 'filter', run: clearLiveFilters }] : [])
    ] : []),
    { title: theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme', icon: theme === 'light' ? 'moon' : 'sun', run: toggleTheme }
  ].map(action => ({ ...action, group: 'Quick actions' })).concat(
    planning.librarySummaries.map(item => ({
      group: 'Architectures', title: item.name, detail: `${item.nodeCount} services`, icon: 'layers',
      run: () => { planning.openArchitecture(item.id); switchMode('planning'); }
    })),
    sourceBusy ? [] : examples.map(example => ({
      group: 'Sample topologies', title: example.title, icon: example.icon,
      run: () => { openSample(example.id); switchMode('live'); }
    }))
  );

  return <main className={styles.appShell} data-theme={theme}>
    <section className={styles.mainView}>
      {commandsOpen && <CommandPalette actions={actions} graph={topologyGraph} context={topologyContext} services={SERVICE_MAP}
        onResource={data => { setMode('live'); revealPin(data); }} onClose={() => setCommandsOpen(false)}/>}
      <header className={styles.topbar}>
        <div className={styles.brandLockup}><span className={styles.brandMark}><img src={logo} alt="" aria-hidden="true" draggable="false" /></span><div><span className={styles.brandName}>awsome</span></div></div>
        <nav className={styles.modeSwitch} aria-label="Workspace mode"><button type="button" className={mode === 'live' ? styles.modeActive : ''} aria-pressed={mode === 'live'} onClick={() => switchMode('live')}><Icon name="network" size={15} />Topology</button><button type="button" className={mode === 'planning' ? styles.modeActive : ''} aria-pressed={mode === 'planning'} onClick={() => switchMode('planning')}><Icon name="grid" size={14} />Planner</button></nav>
        <div className={styles.topbarMeta}>
          <button type="button" className={styles.quickFind} onClick={() => setCommandsOpen(true)} aria-label="Quick actions" title="Quick actions (Ctrl+K)">
            <Icon name="search" size={17}/> <span>Quick actions</span> <kbd>Ctrl K</kbd>
          </button>
          {mode === 'live' && <span className={styles.connectionState}>
            {hasDesktop ? <><i />{loading ? 'Scanning' : 'Scanner ready'}</> : <><Icon name="cloud" />Offline mode</>}
          </span>}
          <button type="button" className={styles.themeToggle} aria-pressed={theme === 'dark'} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} /></button>
        </div>
      </header>
      {mode === 'planning' ? <div className={styles.modeStage}><PlanningWorkspace planning={planning} /></div> : null}
      <div className={styles.modeStage} hidden={mode !== 'live'}>
      <div className={styles.workspaceHeading}>
        <div className={styles.topologyTitle}>
          <h1>
            <Popover label="Choose topology" disabled={sourceBusy} className={styles.sourceTrigger}
              trigger={<>{isSample ? topologyContext.title : topologyContext?.profile || 'Live topology'} <Icon name="chevronDown" size={19}/></>}>
              {close => <>
                <strong>Sample topologies</strong>
                {examples.map(item => <button type="button" key={item.id} aria-pressed={item.id === topologyContext?.example}
                  onClick={() => { close(); openSample(item.id); }}>
                  <Icon name={item.icon} size={19}/><div>{item.title}<small>{item.description}</small></div>
                  {item.id === topologyContext?.example && <Icon name="check"/>}
                </button>)}
                {hasDesktop && <><hr/><button type="button" onClick={() => { close(); setSourcesOpen(true); }}>
                  <Icon name="cloud" size={19}/> AWS profiles and saved scans
                </button></>}
              </>}
            </Popover>
          </h1>
          {topologyContext && <>
            <span className={styles.sourceBadge}>{isSample ? 'Sample' : topologyContext.origin === 'saved' ? 'Saved scan' : 'AWS scan'}</span>
            <span><Icon name="globe" size={15} />{topologyRegions.length > 1 ? topologyRegions.length + ' regions' : topologyContext.region}</span>
            {!isSample && <span>{new Date(topologyContext.loadedAt).toLocaleString()}</span>}
          </>}
        </div>
        <div className={styles.actionsGroup}>
          {hasDesktop && topologyGraph && <button className={styles.secondaryBtn} type="button"
            onClick={() => setSourcesOpen(open => !open)} aria-expanded={sourcesOpen} disabled={sourceBusy}>
            <Icon name="cloud" />Scan sources <Icon name="chevronDown" size={14} />
          </button>}
          {topologyGraph && !analysisActive && <details className={styles.exportMenu} ref={exportMenuRef}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary').focus();
              }
            }}
            onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}>
            <summary className={styles.secondaryBtn}><Icon name="download" />Export<Icon name="chevronDown" size={14} /></summary>
            <div>
              <button type="button" disabled={sourceBusy || readyGraph !== topologyGraph || !inventoryRows.length || exporting} onClick={exportImage}>
                <Icon name="image" />{exporting ? 'Preparing PNG…' : hasLiveFilters ? 'Export filtered PNG' : 'Export PNG'}
              </button>
              <button type="button" onClick={exportVisibleResources} disabled={sourceBusy || !inventoryRows.length}>
                <Icon name="list" />{hasLiveFilters ? 'Export filtered CSV' : 'Export CSV'}
              </button>
              <button type="button" onClick={exportRelationships} disabled={sourceBusy || !filteredTopologyGraph.edges.length}>
                <Icon name="link"/>{hasLiveFilters ? 'Filtered connections CSV' : 'Connections CSV'}
              </button>
            </div>
          </details>}
          {topologyStats?.nodes > 0 && <>
            {hasLiveFilters && !analysisActive && <button className={styles.primaryBtn} type="button"
              disabled={sourceBusy || !inventoryRows.length} onClick={() => openTopologyInPlanning('filtered')}>
              <Icon name="grid" />Plan from filtered results
            </button>}
            <button className={hasLiveFilters && !analysisActive ? styles.secondaryBtn : styles.primaryBtn} type="button"
              disabled={sourceBusy} onClick={() => openTopologyInPlanning('full')}>
              <Icon name="grid" />Plan from full scan
            </button>
          </>}
        </div>
      </div>
      <div className={styles.sourcePanel} hidden={!hasDesktop || (topologyGraph && !sourcesOpen)}>
        <div className={styles.toolbarCard} role="group" aria-label="Scan source">
          <div className={styles.fieldGroup}><label htmlFor="aws-profile">AWS profile</label><input id="aws-profile" list="aws-profile-options" value={profile} onChange={(event) => setProfile(event.target.value)} disabled={sourceBusy} placeholder="default" autoComplete="off" /><datalist id="aws-profile-options">{availableProfiles.map((name) => <option key={name} value={name} />)}</datalist></div>
          <div className={styles.fieldGroup}><label htmlFor="aws-region">Primary region</label><input id="aws-region" list="aws-region-options" value={region} onChange={(event) => { const next = event.target.value; setRegion(next); setAdditionalRegions((current) => current.filter((name) => name !== next.trim().toLowerCase())); }} disabled={sourceBusy} autoComplete="off" /><datalist id="aws-region-options">{availableRegions.map((name) => <option key={name} value={name} />)}</datalist></div>
          <div className={styles.regionPicker}><details ref={regionPickerRef}><summary>More regions{additionalRegions.length ? ` (${additionalRegions.length})` : ''}</summary><div className={styles.regionOptions}><strong>Scan additional regions</strong><p>Select enabled regions or enter another region code.</p><div className={styles.regionOptionList}>{availableRegions.filter((name) => name !== region.trim()).map((name) => <label key={name}><input type="checkbox" checked={additionalRegions.includes(name)} disabled={sourceBusy} onChange={() => toggleAdditionalRegion(name)} />{name}</label>)}</div><div className={styles.regionCustomInput}><input value={customRegion} onChange={(event) => setCustomRegion(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomRegion(); } }} disabled={sourceBusy} placeholder="Region code" aria-label="Additional region code" /><button type="button" disabled={sourceBusy || !customRegion.trim()} onClick={addCustomRegion}>Add</button></div>{additionalRegions.length ? <div className={styles.regionSelections}>{additionalRegions.map((name) => <button key={name} type="button" disabled={sourceBusy} onClick={() => toggleAdditionalRegion(name)} aria-label={`Remove ${name} from scan`}>{name} ×</button>)}</div> : null}</div></details></div>
          <div className={styles.snapshotSourceHint}>{scanRegions.length ? `${scanRegions.length} selected region${scanRegions.length === 1 ? '' : 's'}` : 'Enter a region to scan.'}{sourceHint ? ` · ${sourceHint}` : ''}</div>
          <div className={styles.actionsGroup}>
            {canCancelScan ? <button className={styles.secondaryBtn} type="button" onClick={cancelTopologyScan}><Icon name="close" size={15} /> Cancel scan</button> : null}
            <button className={styles.primaryBtn} type="button" disabled={sourceBusy || !scanRegions.length} onClick={fetchTopology}>{loading ? <><span className={styles.buttonSpinner} /> {finishingScan ? 'Saving scan…' : scanPhase === 'cancelling' ? 'Cancelling scan…' : 'Scanning AWS…'}</> : <><Icon name="network" size={15} /> Scan AWS</>}</button>
          </div>
        </div>
        <details className={styles.scanHistory}>
          <summary><Icon name="layers" size={15} /> Saved scans <span>{snapshots.length}</span><Icon name="chevronDown" size={14} /></summary>
          <div className={styles.snapshotBar} role="group" aria-label="Saved scans">
            <div className={styles.snapshotSearch}>
              <input type="search" aria-label="Search saved scans" aria-controls="saved-snapshot" placeholder="Search by profile, region, or date" value={savedScanQuery}
                disabled={sourceBusy || (!snapshots.length && !savedScanQuery)} onChange={(event) => {
                  const query = event.target.value;
                  setSavedScanPicker((picker) => ({ ...picker, query }));
                }} />
              <span role="status">{savedScanQuery.trim() && snapshots.length ? `${visibleSnapshots.length} of ${snapshots.length} scans` : ''}</span>
            </div>
            <label htmlFor="saved-snapshot">Saved scans</label>
            <select id="saved-snapshot" value={selectedSavedScan?.id ?? ''} disabled={sourceBusy || !visibleSnapshots.length}
              onChange={(event) => {
                const selectedId = event.target.value;
                setSavedScanPicker((picker) => ({ ...picker, selectedId }));
              }}
              aria-describedby={comparisonIssue ? 'saved-scan-comparison-hint' : undefined}>
              {!selectedSavedScan ? <option value="" disabled>{!snapshots.length ? 'No saved scans' : visibleSnapshots.length ? 'Choose a saved scan' : 'No matching scans'}</option> : null}
              {visibleSnapshots.map((item) => <option key={item.id} value={item.id}>{item.id === currentSnapshotId ? 'Viewing · ' : ''}{item.profile} / {item.region} · {formatSavedScanTime(item.capturedAt)} · {item.nodes} resource{item.nodes === 1 ? '' : 's'}</option>)}
            </select>
            <button className={styles.secondaryBtn} type="button" disabled={sourceBusy || !selectedSavedScan || selectedSavedScan.id === currentSnapshotId} onClick={() => runSnapshotAction('open', openSavedSnapshot)}>Open saved scan</button>
            <button className={styles.secondaryBtn} type="button" ref={compareButtonRef} disabled={sourceBusy || !selectedSavedScan || Boolean(comparisonIssue)} onClick={() => runSnapshotAction('compare', compareSavedSnapshot)}>Compare with canvas</button>
            <button className={styles.secondaryBtn} type="button" disabled={sourceBusy || !selectedSavedScan} onClick={() => runSnapshotAction('delete', deleteSavedSnapshot)} aria-label="Delete selected saved scan"><Icon name="trash" size={15} /></button>
            <details className={styles.retentionMenu}><summary>Storage</summary><div><strong>{snapshots.length} saved scans · {(snapshots.reduce((sum, item) => sum + (item.bytes || 0), 0) / 1024 / 1024).toFixed(1)} MB</strong><label>Keep newest per source<select value={retentionCount} disabled={sourceBusy} onChange={(event) => setRetentionCount(Number(event.target.value))}><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option></select></label><button className={styles.secondaryBtn} type="button" disabled={sourceBusy || !snapshots.length} onClick={() => runSnapshotAction('prune', pruneSavedSnapshots)}>{snapshotAction === 'prune' ? 'Checking saved scans…' : 'Review cleanup'}</button></div></details>
            <div className={styles.comparisonHint} id="saved-scan-comparison-hint" role="status">{comparisonIssue}</div>
          </div>
        </details>
      </div>
      {error ? <div className={styles.errorBanner} role="alert"><Icon name="info" size={17} /><p>{error}</p></div> : null}
      {!analysisActive && unsupportedFilteredGraph === filteredTopologyGraph ? (
        <div className={styles.errorBanner} role="alert"><Icon name="info" size={17} /><p>None of the resources matching the current filters can be imported into the planner.</p></div>
      ) : null}
      {snapshotStale && !loading && topologyContext ? <div className={styles.warningBanner} role="status"><Icon name="info" size={17} /><div><strong>Showing a previous snapshot</strong><p>The latest load failed. This graph still shows {topologyContext.profile} in {topologyContext.region} from {new Date(topologyContext.loadedAt).toLocaleString()}.</p></div></div> : null}
      {topologyWarnings.length ? <section className={styles.warningBanner} role="status" aria-live="polite" aria-label="Incomplete AWS inventory warnings"><Icon name="info" size={17} /><div><strong>{snapshotStale ? 'Previous snapshot had incomplete inventory' : 'Topology loaded with incomplete inventory'}</strong><p>Some AWS resources could not be read. The displayed topology includes all successfully discovered resources.</p><ul>{topologyWarnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul></div></section> : null}
      {!analysisActive && topologyRegions.length > 1 ? <div className={styles.regionFilterBar} role="group" aria-label="Filter topology by region"><span>Regions</span><button type="button" aria-pressed={!selectedLiveRegions.length} className={!selectedLiveRegions.length ? styles.regionFilterActive : ''} onClick={() => setSelectedLiveRegions([])}>All</button>{topologyRegions.map((name) => <button key={name} type="button" aria-pressed={selectedLiveRegions.length === 1 && selectedLiveRegions[0] === name} className={selectedLiveRegions.length === 1 && selectedLiveRegions[0] === name ? styles.regionFilterActive : ''} onClick={() => setSelectedLiveRegions([name])}>{name} · {topologyGraph.nodes.filter((node) => liveNodeRegion(node.data) === name).length}</button>)}</div> : null}
      <div className={styles.status} role="status">
        {status ? <><span className={`${styles.statusDot} ${loading ? styles.statusDotLoading : ''}`} />{status}</> : null}
      </div>
      <div ref={workspaceRef} className={`${styles.workspace} ${expanded && liveView === 'canvas' ? styles.expanded : ''} ${!topologyGraph || analysisActive || collapsed ? styles.workspaceEmpty : ''}`} style={{ '--inspector-width': `${inspectorWidth}px` }}>
        <section className={styles.graphPanel} aria-label={analysisActive ? 'Analyze scan' : inventoryActive ? 'AWS resource inventory' : 'AWS topology graph'}>
          {topologyGraph && <div className={styles.canvasTools}>
            <div className={styles.viewSwitch} role="group" aria-label="Topology view">
              <button type="button" aria-pressed={liveView === 'canvas'} onClick={() => setLiveView('canvas')}><Icon name="network" />Canvas</button>
              <button type="button" aria-pressed={inventoryActive} onClick={() => goToView('inventory')}><Icon name="list" />Inventory</button>
              <button type="button" aria-pressed={analysisActive} onClick={() => analysisSelection ? goToView('analysis') : analyze('path')}><Icon name="layers" />Analyze</button>
            </div>
            {!analysisActive && <div className={styles.liveResultControls}>
              <label className={styles.liveSearchBox}><Icon name="search" size={17} />
                <input type="search" ref={searchInput} value={liveSearch} onChange={event => setLiveSearch(event.target.value)}
                  disabled={loading} placeholder="Find a resource…" aria-label="Search live topology resources"
                  onKeyDown={event => {
                    if (event.key === 'Escape') { event.preventDefault(); setLiveSearch(''); event.currentTarget.blur(); }
                    if (event.key === 'Enter' && inventoryRows.length) {
                      inspectInventoryResource(inventoryRows[0]);
                      event.currentTarget.blur();
                    }
                  }} />
                {!liveSearch && <kbd>/</kbd>}
              </label>
              <button type="button" className={styles.secondaryBtn} aria-pressed={pinnedOnly}
                disabled={!pins.size && !pinnedOnly} title={pins.size ? 'Show only pinned resources' : 'Pin a resource from its details first'}
                onClick={() => {
                  clearLiveFilters();
                  setPinnedOnly(!pinnedOnly);
                  closeSelection();
                }}><Icon name="pin" />Pinned{pins.size > 0 && ' ' + pins.size}</button>
              {collapsed && <button type="button" className={styles.secondaryBtn} onClick={() => setCollapsed(false)}
                aria-label="Show overview" title="Show overview"><Icon name="panel"/></button>}
            </div>}
          </div>}
          {hasLiveFilters && !analysisActive && <div className={styles.filterStrip}>
            <span role="status">{inventoryRows.length} of {topologyStats.nodes} resources · {filteredTopologyGraph.edges.length} of {topologyStats.edges} connections</span>
            {resultScope && <strong>{resultScope.name}</strong>}
            {focus && <>
              <strong>{focus.name}</strong>
              {[1, 2].map(hops => <button type="button" key={hops} aria-pressed={focus.hops === hops}
                onClick={() => setFocus({ ...focus, hops })}>{hops} {hops === 1 ? 'hop' : 'hops'}</button>)}
            </>}
            {selectedLiveTypes.map(type => <button type="button" key={type} onClick={() => toggleLiveResourceType(type)}>
              {SERVICE_MAP[type]?.heading || type} ×
            </button>)}
            <button type="button" onClick={clearLiveFilters}>Clear filters</button>
          </div>}
          {!topologyStats && !loading ? <div className={styles.welcome}>
            <div className={styles.exampleNetwork} aria-hidden="true">
              <Icon name="database" size={38} /><Icon name="cloud" size={54} /><Icon name="layers" size={38} />
            </div>
            <h2>Explore your AWS network</h2>
            <p>{snapshots.length ? 'Scan AWS or open a saved scan to explore its resources.' : 'Choose a profile and region above, or try an offline example.'}</p>
            <button className={styles.secondaryBtn} type="button" disabled={sourceBusy} onClick={openSample}><Icon name="network" />Explore sample topology</button>
          </div> : null}
          {!analysisActive && topologyStats && !loading && !filteredTopologyGraph.nodes.length ? <div className={styles.emptyState}><span className={styles.emptyIcon}><Icon name="search" size={26} /></span><h2>{hasLiveFilters ? 'No matching resources' : 'No resources found'}</h2><p>{hasLiveFilters ? 'Change the search or filters to see more resources.' : 'This scan found no resources in the supported inventory.'}</p>{hasLiveFilters ? <button className={styles.secondaryBtn} type="button" onClick={clearLiveFilters}>Clear filters</button> : null}</div> : null}
          {loading ? <div className={styles.loadingOverlay} role="status" aria-live="polite"><div className={styles.scanProgressHeading}><span className={styles.loadingPulse} />{finishingScan ? 'Saving scan to this device…' : scanPhase === 'cancelling' ? 'Cancelling scan…' : scanProgress?.regions?.length ? `${scanProgress.regions.filter((item) => item.status === 'succeeded' || item.status === 'failed').length} of ${scanProgress.regions.length} regions finished` : 'Connecting to AWS…'}</div>{!finishingScan && scanProgress?.regions?.length ? <ul className={styles.scanRegionList}>{scanProgress.regions.map((item) => <li key={item.region}><strong>{item.region}</strong><span className={item.status === 'failed' ? styles.scanRegionFailed : ''}>{item.status === 'queued' ? 'Waiting' : item.status === 'succeeded' ? 'Complete' : item.status === 'failed' ? 'Failed' : `${item.completed} of ${item.total} · ${item.stage}`}</span></li>)}</ul> : null}</div> : null}
          <div className={styles.liveResultArea}>
            {liveView === 'canvas' && inventoryRows.length > 0 && <div className={styles.canvasToolActions}>
              <button type="button" onClick={() => adjustLiveZoom(1 / 1.2)} aria-label="Zoom out" title="Zoom out"><Icon name="minus" /></button>
              <span ref={zoomLabelRef}>{Math.round((cyInstanceRef.current?.zoom() || 1) * 100)}%</span>
              <button type="button" onClick={() => adjustLiveZoom(1.2)} aria-label="Zoom in" title="Zoom in"><Icon name="plus" /></button>
              <button type="button" onClick={applyZoomedFit} aria-label="Fit topology to view" title="Fit topology to view (0)"><Icon name="fit" /></button>
              <button type="button" onClick={focusFirstResult} aria-label="Focus first matching resource" title="Focus first matching resource"><Icon name="cursor" /></button>
            </div>}
            {liveView === 'canvas' && inventoryRows.length > 0 && readyGraph === topologyGraph && (
              <CanvasTools cy={cyInstanceRef.current} services={SERVICE_MAP} graph={filteredTopologyGraph}
                expanded={expanded} toggleExpanded={() => setExpanded(!expanded)}
                onArrange={arrangeTopology} onReset={() => arrangeTopology('reset')}
                labels={showLabels} onToggleLabels={() => setShowLabels(!showLabels)}/>
            )}
            <div
              ref={cyContainerRef}
              className={`${styles.cy} ${topologyGraph ? styles.cyInteractive : ''} ${inventoryActive || analysisActive ? styles.cyConcealed : ''}`}
              title={topologyGraph ? 'Drag empty canvas space to move around the topology' : undefined}
            />
            {analysisActive && topologyContext && <TopologyAnalysis key={topologyContext.loadedAt} graph={topologyGraph} context={topologyContext}
              regions={topologyRegions} services={SERVICE_MAP} planningServices={planningServiceByKey} plan={planning.planningDocument} selection={analysisSelection} setSelection={setAnalysisSelection} onShow={showResult} onInspect={revealPin}
              onPlan={openTopologyInPlanning} planDisabled={sourceBusy} edgeLabel={toDisplayEdge} />}
            {inventoryActive && inventoryRows.length ? <ResourceInventory
              key={JSON.stringify([topologyContext?.loadedAt, liveSearch, selectedLiveTypes, selectedLiveRegions, focus, pinnedOnly, resultScope?.name])}
              rows={inventoryRows} pins={pins} togglePin={togglePin} counts={counts} onAnalyze={analyze}
              selectedId={selectedNode?.id}
              onSelect={inspectInventoryResource}
            /> : null}
          </div>
          {liveView === 'canvas' && hoveredResource && !hoveredEdge && <div className={styles.edgeHint}>
            <strong>{hoveredResource.name || 'Resource'}</strong><span>{hoveredResource.resourceId}</span>
          </div>}
          {liveView === 'canvas' && hoveredEdge ? <div className={styles.edgeHint}><strong>Relationship</strong><span>{hoveredEdge.label}</span></div> : null}
        </section>
        <div className={styles.inspectorShell} hidden={!topologyGraph || analysisActive || collapsed}>
        <div className={styles.inspectorResizeHandle} role="separator" aria-label="Resize topology details" aria-orientation="vertical" aria-valuemin="220" aria-valuemax={maxInspectorWidth()} aria-valuenow={Math.round(inspectorWidth)} tabIndex={0} onPointerDown={beginInspectorResize} onPointerMove={moveInspectorResize} onPointerUp={endInspectorResize} onPointerCancel={endInspectorResize} onKeyDown={resizeInspectorByKeyboard} title="Drag left or right to resize details"><Icon name="resizeHorizontal" size={15} /></div>
        <aside ref={inspectorRef} className={styles.inspector} aria-label="Topology details">
          {comparison ? <SnapshotComparison
            key={JSON.stringify([comparison.earlier.id, comparison.earlier.capturedAt, comparison.later.id, comparison.later.capturedAt])}
            comparison={comparison}
            headingRef={comparisonHeadingRef}
            onClose={() => {
              setComparison(null);
              if (comparison.manual && !compareButtonRef.current?.disabled) compareButtonRef.current?.focus();
            }}
          /> : selectedNode ? <>
            <div className={styles.inspectorHeader}>
              <div className={styles.resourceType}><i style={{ backgroundColor: selectedService.fallbackColor }} />{selectedService.heading}</div>
              <button className={styles.closeButton} type="button" onClick={closeSelection} aria-label="Close resource details"><Icon name="close" size={15} /></button>
            </div>
            <h2>{selectedNode.label || selectedNode.resourceId}</h2>
            {selectedNodeHidden && <p className={styles.filteredSelectionNote}>Hidden by the current filter</p>}
            <div className={styles.nodeActions}>
              <button type="button" className={styles.secondaryBtn} onClick={() => togglePin(selectedNode.id)} aria-pressed={pins.has(selectedNode.id)}>
                <Icon name="pin" />{pins.has(selectedNode.id) ? 'Unpin' : 'Pin'}
              </button>
              <button type="button" className={styles.secondaryBtn} onClick={() => focusResource(selectedNode, 1)}
                title="Replace filters with this resource and its direct connections"><Icon name="network" />Focus connections</button>
            </div>
            <div className={styles.nodeActions}>
              <button type="button" className={styles.secondaryBtn} onClick={() => analyze('path')}><Icon name="route"/>Trace a path</button>
              <button type="button" className={styles.secondaryBtn} onClick={() => analyze('compare')}><Icon name="compare"/>Compare</button>
            </div>
            <dl className={styles.detailsList}>
              <div><dt>Resource ID</dt><dd>{selectedNode.resourceId}</dd></div>
              <div><dt>Resource type</dt><dd>{selectedService.heading}</dd></div>
              <CapturedResourceProperties details={selectedNode.details} />
              <div><dt>Region</dt><dd>{selectedNode.region || topologyContext?.region || 'unknown'}</dd></div>
              <div><dt>Profile</dt><dd>{topologyContext?.profile || 'unknown'}</dd></div>
            </dl>
            <ConnectedResources key={selectedNode.id} graph={filteredTopologyGraph} rows={inventoryRows}
              selectedId={selectedNode.id} onSelect={inspectInventoryResource} />
          </> : selectedEdge ? <><div className={styles.inspectorHeader}><div className={styles.resourceType}><i style={{ backgroundColor: '#6964e2' }} />Relationship</div><button className={styles.closeButton} type="button" onClick={closeSelection} aria-label="Close relationship details"><Icon name="close" size={15} /></button></div><h2>{selectedEdge.label}</h2>{selectedEdgeHidden ? <p className={styles.filteredSelectionNote}>Hidden by the current filter</p> : null}<dl className={styles.detailsList}><div><dt>From</dt><dd>{selectedEdge.source}</dd></div><div><dt>To</dt><dd>{selectedEdge.target}</dd></div></dl></> : topologyGraph && <TopologyOverview
            graph={topologyGraph} visible={filteredTopologyGraph} filtered={hasLiveFilters}
            counts={resourceCounts} services={SERVICE_MAP} selectedTypes={selectedLiveTypes}
            toggleType={toggleLiveResourceType} onCollapse={() => setCollapsed(true)} pins={pins} onSelect={revealPin} onUnpin={togglePin} />}
        </aside>
        </div>
      </div>
      </div>
      {pendingPlanImport ? (
        <dialog
          className={styles.importDialog}
          ref={planImportDialogRef}
          aria-labelledby="import-plan-title"
          onCancel={(event) => { event.preventDefault(); finishPlanImport('cancel'); }}
        >
          <span className={styles.dialogIcon}><Icon name="layers" size={20} /></span>
          <h2 id="import-plan-title">{{
            full: 'Plan from full scan',
            filtered: 'Plan from filtered results',
            path: 'Plan from traced path'
          }[pendingPlanImport.scope]}</h2>
          <p>{pendingPlanImport.scope === 'filtered'
            ? 'This imports supported resources that match the current filters. A connection is omitted if either endpoint is filtered out or unsupported by the planner.'
            : pendingPlanImport.warnAboutHiddenResources
              ? 'All importable resources from the scan are included, even those hidden by filters.'
              : 'Choose where to add these resources.'}</p>
          <p className={styles.importDestination}>Current architecture <strong>{pendingPlanImport.destination}</strong></p>
          <div className={styles.importSummary}><span>{pendingPlanImport.graph.nodes.length} resource{pendingPlanImport.graph.nodes.length === 1 ? '' : 's'}</span><span>{pendingPlanImport.graph.edges.length} connection{pendingPlanImport.graph.edges.length === 1 ? '' : 's'}</span></div>
          <div className={styles.importChoices}>
            <button className={`${styles.importChoice} ${styles.importChoicePrimary}`} type="button" onClick={() => finishPlanImport('new')}><strong>Create new architecture</strong><span>Save these resources as a separate plan and keep your current architecture.</span></button>
            <button className={styles.importChoice} type="button" onClick={() => finishPlanImport('append')}><strong>Add to current architecture</strong><span>Keep your existing work and add new resources and connections.</span></button>
            <button className={styles.importChoice} type="button" onClick={() => finishPlanImport('replace')}><strong>Replace current canvas</strong><span>Replace existing services and connections with these resources.</span></button>
          </div>
          <div className={styles.dialogActions}><button className={styles.secondaryBtn} type="button" onClick={() => finishPlanImport('cancel')}>Cancel</button></div>
        </dialog>
      ) : null}
    </section>
  </main>;
}
