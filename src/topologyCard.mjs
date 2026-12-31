// Fixed artwork shared by every node of a type. Resource names stay native
// Cytoscape labels, so arbitrary scan text never enters the SVG.
const gateway = '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>';
const route = '<path d="M3 6h18m-4-4 4 4-4 4M21 18H3m4-4-4 4 4 4"/>';
const target = '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>';
const glyphs = {
  igw: gateway, nat: gateway, egress_only_igw: gateway, transit_gateway: gateway,
  vpc_endpoint: target, vpc_peering: route, route_table: route, transit_gateway_attachment: route,
  transit_gateway_route_table: route, listener: gateway, listener_rule: route, target_group: target,
  target_ec2: target, target_ip: target, target_lambda: target, target_alb: target,
  vpc: '<path d="M6 17a4 4 0 1 1 1-8 5.5 5.5 0 0 1 10.6 1A3.6 3.6 0 0 1 18 17H6Z"/><path d="M12 17v4m-4 0h8"/>',
  subnet: '<rect x="8" y="2" width="8" height="6" rx="1.5"/><rect x="2" y="16" width="7" height="6" rx="1.5"/><rect x="15" y="16" width="7" height="6" rx="1.5"/><path d="M12 8v4m-6.5 4v-4h13v4"/>',
  sg: '<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5Z"/><path d="m9 12 2 2 4-5"/>',
  ec2: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  rds: '<ellipse cx="12" cy="5.5" rx="8" ry="3.5"/><path d="M4 5.5v13c0 4.7 16 4.7 16 0v-13M4 12c0 4.7 16 4.7 16 0"/>',
  alb: '<circle cx="12" cy="12" r="10"/><path d="M12 5v5m-6 6 6-6 6 6m-12-3v3h3m9-3v3h-3"/>'
};

const subtitles = {
  vpc: 'Amazon VPC', ec2: 'EC2 instance', rds: 'RDS instance', sg: 'Security group', alb: 'Application LB', nlb: 'Network LB', listener: 'Listener', target_group: 'Target Group',
  target_ec2: 'EC2 Target', target_ip: 'IP Target', target_lambda: 'Lambda Target', target_alb: 'ALB Target',
  transit_gateway_attachment: 'Transit Attachment', transit_gateway_route_table: 'Transit Route Table',
  egress_only_igw: 'Egress-only IGW', vpc_peering: 'VPC Peering'
};

function symbol(type, color) {
  const glyph = type === 'nlb' ? glyphs.alb : glyphs[type] || target;
  return `<defs>
      <linearGradient id="tile" x1="0" x2=".8" y1="0" y2="1">
        <stop stop-color="color-mix(in srgb, ${color} 74%, white)"/>
        <stop offset=".58" stop-color="${color}"/>
        <stop offset="1" stop-color="color-mix(in srgb, ${color} 86%, #192047)"/>
      </linearGradient>
    </defs>
    <rect width="44" height="44" rx="12" fill="url(#tile)"/>
    <g transform="translate(10 10)" fill="none" stroke="white" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">
      ${glyph}
    </g>`;
}

export function serviceSymbol(type, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44">${symbol(type, color)}</svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}

export function topologyCard(type, { heading, fallbackColor: color }, dark) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="672" height="228" viewBox="0 0 224 76">
    <g transform="translate(14 16)">${symbol(type, color)}</g>
    <text x="71" y="55" font-family="Arial, sans-serif" font-size="14" fill="${dark ? '#b8bed6' : '#626c83'}">${subtitles[type] || heading}</text>
  </svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}
