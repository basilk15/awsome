import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH } from './liveTopology.mjs';

export const PLANNING_TEMPLATES = [
  {
    id: 'serverless-api',
    name: 'Serverless API',
    description: 'Route API Gateway requests to Lambda and store application data in DynamoDB.',
    services: [
      ['api', 'api', 'HTTP API'],
      ['function', 'lambda', 'Request handler'],
      ['table', 'dynamodb', 'App data']
    ],
    connections: [
      ['api', 'function', 'Invokes'],
      ['function', 'table', 'Reads and writes']
    ]
  },
  {
    id: 'static-site',
    name: 'Static website',
    description: 'Deliver a static site through CloudFront with Amazon S3 as the origin.',
    services: [
      ['distribution', 'cloudfront', 'Site distribution'],
      ['origin', 's3', 'Site assets']
    ],
    connections: [
      ['distribution', 'origin', 'Fetches files']
    ]
  },
  {
    id: 'queue-worker',
    name: 'Queue worker',
    description: 'Process SQS messages with Lambda and send failed messages to a dead-letter queue.',
    services: [
      ['queue', 'sqs', 'Work queue'],
      ['worker', 'lambda', 'Message processor'],
      ['dead-letter-queue', 'sqs', 'Dead-letter queue', 1, 1]
    ],
    connections: [
      ['queue', 'worker', 'Triggers'],
      ['queue', 'dead-letter-queue', 'Redrives failures']
    ]
  }
];

export function buildPlanningTemplateGraph(template) {
  return {
    nodes: template.services.map(([id, serviceKey, name, column, row = 0], index) => ({
      id,
      serviceKey,
      name,
      x: 32 + (column ?? index) * 280,
      y: 48 + row * 170,
      width: DEFAULT_NODE_WIDTH,
      height: DEFAULT_NODE_HEIGHT
    })),
    edges: template.connections.map(([source, target, label]) => ({
      id: `${source}-to-${target}`,
      source,
      target,
      label
    }))
  };
}
