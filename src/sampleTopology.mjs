// A small, fictional configuration. Keep its identities distinct from AWS resources.
const region = 'us-east-1';
const resources = [
  // key, type, name, column, row, captured properties
  ['network', 'vpc', 'Production VPC', 0, 0, { CIDR: '10.0.0.0/16' }],
  ['public', 'subnet', 'Public subnet', -1.5, 1, { CIDR: '10.0.1.0/24', 'Availability Zone': 'us-east-1a' }],
  ['app', 'subnet', 'App subnet', 0, 1, { CIDR: '10.0.2.0/24', 'Availability Zone': 'us-east-1a' }],
  ['data', 'subnet', 'Data subnet', 1.5, 1, { CIDR: '10.0.3.0/24', 'Availability Zone': 'us-east-1b' }],
  ['web', 'alb', 'Web balancer', -1.5, 2, { Scheme: 'Internet-facing' }],
  ['api', 'ec2', 'API server', -0.5, 2, { 'Instance type': 't3.medium', 'Private IP': '10.0.2.15' }],
  ['worker', 'ec2', 'Queue worker', 0.5, 2, { 'Instance type': 't3.small', 'Private IP': '10.0.2.16' }],
  ['orders', 'rds', 'Orders DB', 1.5, 2, { Engine: 'PostgreSQL', Port: 5432 }],
  ['web-sg', 'sg', 'Web access', -1.5, 3, { Description: 'Load balancer security group' }],
  ['app-sg', 'sg', 'App access', 0, 3, { Description: 'Shared application security group' }],
  ['db-sg', 'sg', 'Database access', 1.5, 3, { Description: 'Orders database security group' }]
];

const links = [
  ['network', 'public', 'contains'], ['network', 'app', 'contains'], ['network', 'data', 'contains'],
  ['public', 'web', 'associated with'], ['app', 'api', 'hosts'], ['app', 'worker', 'hosts'], ['data', 'orders', 'associated with'],
  ['web', 'web-sg', 'uses'], ['api', 'app-sg', 'uses'], ['worker', 'app-sg', 'uses'], ['orders', 'db-sg', 'uses']
];

export const examples = [
  { id: 'web', title: 'Web application', description: 'Three subnets and a database', icon: 'layout', resources, links },
  {
    id: 'api', title: 'Load-balanced API', description: 'From HTTPS listener to registered targets', icon: 'route',
    resources: [
      ['gateway', 'alb', 'Public API', 0, 0, { Scheme: 'Internet-facing' }],
      ['https', 'listener', 'HTTPS listener', 0, 1, { Protocol: 'HTTPS', Port: 443 }],
      ['orders', 'listener_rule', 'Orders route', -1, 2, { Priority: 1, Path: '/orders/*' }],
      ['stock', 'listener_rule', 'Stock route', 1, 2, { Priority: 2, Path: '/stock/*' }],
      ['order-group', 'target_group', 'Orders pool', -1, 3, { Protocol: 'HTTP', Port: 8080 }],
      ['stock-group', 'target_group', 'Stock pool', 1, 3, { Protocol: 'HTTP', Port: 8080 }],
      ['orders-10.0.2.8-8080-0', 'target_ip', '10.0.2.8', -1.5, 4, { Port: 8080, 'Availability Zone': 'us-east-1a' }],
      ['orders-10.0.3.6-8080-1', 'target_ip', '10.0.3.6', -0.5, 4, { Port: 8080, 'Availability Zone': 'us-east-1b' }],
      ['stock-10.0.2.7-8080-0', 'target_ip', '10.0.2.7', 0.5, 4, { Port: 8080, 'Availability Zone': 'us-east-1a' }],
      ['stock-10.0.3.9-8080-1', 'target_ip', '10.0.3.9', 1.5, 4, { Port: 8080, 'Availability Zone': 'us-east-1b' }]
    ],
    links: [
      ['gateway', 'https', 'listens on'], ['https', 'orders', 'evaluates'], ['https', 'stock', 'evaluates'],
      ['orders', 'order-group', 'forwards to'], ['stock', 'stock-group', 'forwards to'],
      ['order-group', 'orders-10.0.2.8-8080-0', 'registers'], ['order-group', 'orders-10.0.3.6-8080-1', 'registers'],
      ['stock-group', 'stock-10.0.2.7-8080-0', 'registers'], ['stock-group', 'stock-10.0.3.9-8080-1', 'registers']
    ]
  },
  {
    id: 'regional', title: 'Regional replicas', description: 'Compare two regional deployments', icon: 'globe',
    resources: ['us-east-1', 'eu-west-1'].flatMap((area, i) => {
      const zone = i ? 'Ireland' : 'Virginia';
      const x = i ? 1.1 : -1.1;
      return [
        [area, 'vpc', zone + ' VPC', x, 0, { CIDR: `10.${i}.0.0/16` }, area],
        [area + '-app', 'subnet', 'App subnet', x - 0.52, 1, { CIDR: `10.${i}.1.0/24`, 'Availability Zone': area + 'a' }, area],
        [area + '-db', 'subnet', 'DB subnet', x + 0.52, 1, { CIDR: `10.${i}.2.0/24`, 'Availability Zone': area + 'b' }, area],
        [area + '-api', 'ec2', zone + ' API', x - 0.52, 2, { 'Instance type': i ? 't3.small' : 't3.medium', 'Private IP': `10.${i}.1.12` }, area],
        [area + '-orders', 'rds', zone + ' DB', x + 0.52, 2, { Engine: 'PostgreSQL', Port: 5432 }, area],
        [area + '-access', 'sg', 'App access', x, 3, { Description: zone + ' application' }, area]
      ];
    }),
    links: ['us-east-1', 'eu-west-1'].flatMap(area => [
      [area, area + '-app', 'contains'], [area, area + '-db', 'contains'],
      [area + '-app', area + '-api', 'hosts'], [area + '-db', area + '-orders', 'associated with'],
      [area + '-api', area + '-access', 'uses'], [area + '-orders', area + '-access', 'uses']
    ])
  }
];

export function sampleTopology(id = 'web') {
  const example = examples.find(item => item.id === id) ?? examples[0];
  const regions = [...new Set(example.resources.map(item => item[6] ?? region))];
  const ids = new Map(example.resources.map(([key, type, , , , , area]) =>
    [key, `${area ? area + '::' : ''}${type}-sample-${key}`]));
  return {
    context: {
      profile: example.id === 'web' ? 'awsome-sample' : `awsome-sample-${example.id}`,
      origin: 'sample', example: example.id, title: example.title,
      region: regions.join(', '), regions, loadedAt: new Date().toISOString()
    },
    graph: {
      regions,
      nodes: example.resources.map(([key, type, label, column, row, details, area = region]) => ({
        data: { id: ids.get(key), type, label, region: area, details: { ...details } },
        position: { x: column * 274, y: row * (example.id === 'api' ? 144 : 164) }
      })),
      edges: example.links.map(([from, to, label]) => ({
        data: { id: `sample-${from}-${to}`, source: ids.get(from), target: ids.get(to), label }
      }))
    }
  };
}
