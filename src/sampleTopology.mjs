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

export function sampleTopology() {
  const ids = new Map(resources.map(([key, type]) => [key, `${type}-sample-${key}`]));
  return {
    context: { profile: 'awsome-sample', origin: 'sample', region, regions: [region], loadedAt: new Date().toISOString() },
    graph: {
      regions: [region],
      nodes: resources.map(([key, type, label, column, row, details]) => ({
        data: { id: ids.get(key), type, label, region, details },
        position: { x: column * 260, y: row * 168 }
      })),
      edges: links.map(([from, to, label]) => ({
        data: { id: `sample-${from}-${to}`, source: ids.get(from), target: ids.get(to), label }
      }))
    }
  };
}
