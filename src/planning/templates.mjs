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
  },
  {
    id: 'container-service',
    name: 'Container service',
    description: 'Balance requests across an ECS service with a shared database and cache.',
    services: [
      ['ingress', 'alb', 'Public endpoint', 0, 0.5],
      ['service', 'ecs', 'API containers', 1, 0.5],
      ['database', 'aurora', 'Orders database', 2, 0],
      ['cache', 'elasticache', 'Session cache', 2, 1]
    ],
    connections: [
      ['ingress', 'service', 'Forwards'],
      ['service', 'database', 'Persists orders'],
      ['service', 'cache', 'Caches sessions']
    ]
  },
  {
    id: 'event-fanout',
    name: 'Event fan-out',
    description: 'Deliver each order event to two independent queues and worker functions.',
    services: [
      ['topic', 'sns', 'Order events', 0, 0.5],
      ['inbox', 'sqs', 'Email queue', 1, 0],
      ['orders', 'sqs', 'Fulfillment queue', 1, 1],
      ['mailer', 'lambda', 'Email sender', 2, 0],
      ['worker', 'lambda', 'Fulfillment', 2, 1]
    ],
    connections: [
      ['topic', 'inbox', 'Delivers'], ['topic', 'orders', 'Delivers'],
      ['inbox', 'mailer', 'Triggers'], ['orders', 'worker', 'Triggers']
    ]
  },
  {
    id: 'data-lake',
    name: 'Analytics pipeline',
    description: 'Catalog S3 data with Glue, query it in Athena and build QuickSight dashboards.',
    services: [
      ['raw', 's3', 'Data lake', 0, 0],
      ['catalog', 'glue', 'Data catalog', 0, 1],
      ['query', 'athena', 'Sales queries', 1, 0.5],
      ['dashboard', 'quicksight', 'Sales dashboard', 2, 0.5]
    ],
    connections: [
      ['catalog', 'raw', 'Crawls'], ['query', 'catalog', 'Uses schema'],
      ['query', 'raw', 'Queries'], ['dashboard', 'query', 'Visualizes']
    ]
  },
  {
    id: 'image-processing',
    name: 'Image processing',
    description: 'Classify uploaded images and store labels for fast lookups.',
    services: [
      ['uploads', 's3', 'Image uploads', 0, 0.5],
      ['handler', 'lambda', 'Image handler', 1, 0.5],
      ['vision', 'rekognition', 'Label detection', 2, 0],
      ['labels', 'dynamodb', 'Image metadata', 2, 1]
    ],
    connections: [
      ['uploads', 'handler', 'Object created'],
      ['handler', 'vision', 'Detects labels'],
      ['handler', 'labels', 'Saves labels']
    ]
  },
  {
    id: 'assistant-api',
    name: 'AI assistant',
    description: 'Build a chat API with Amazon Bedrock and a conversation history store.',
    services: [
      ['api', 'api', 'Chat API', 0, 0.5],
      ['chat', 'lambda', 'Chat handler', 1, 0.5],
      ['model', 'bedrock', 'Model inference', 2, 0],
      ['history', 'dynamodb', 'Chat history', 2, 1]
    ],
    connections: [
      ['api', 'chat', 'Invokes'], ['chat', 'model', 'Sends prompt'], ['chat', 'history', 'Stores history']
    ]
  },
  {
    id: 'scheduled-workflow',
    name: 'Scheduled workflow',
    description: 'Run a nightly export with EventBridge, Step Functions and Lambda.',
    services: [
      ['schedule', 'eventbridge', 'Nightly schedule', 0, 0],
      ['workflow', 'stepfunctions', 'Export workflow', 1, 0],
      ['export', 'lambda', 'Report builder', 2, 0],
      ['archive', 's3', 'Reports archive', 3, 0],
      ['alerts', 'sns', 'Failure alerts', 1, 1]
    ],
    connections: [
      ['schedule', 'workflow', 'Starts'], ['workflow', 'export', 'Invokes'],
      ['export', 'archive', 'Writes report'], ['workflow', 'alerts', 'On error']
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
