# awsome guide

[Back to awsome](../README.md) · [Run locally](#development) · [AWS permissions](#aws-profiles-and-permissions) · [Data and backups](#local-data)

awsome opens a fictional web application. Try it in the desktop app or the browser without AWS credentials. Choose the diagram title to switch to a load-balanced API, compare two regional deployments, or open a topology file. Samples stay out of scan history.

Press **Ctrl+K** to jump to a resource, saved view, architecture, or action. Press **?** for the keyboard guide. On macOS, use Command in place of Ctrl.

## Explore a topology

- **Canvas** shows recorded configuration relationships. Drag empty space to pan, scroll to zoom, or move a card toward the edge to pan while dragging. Press **0** to fit the graph. Use the minimap to navigate larger diagrams.
- **Layout** arranges resources vertically, horizontally, or in a compact grid. Toggle connection labels or restore the starting layout here. **Ctrl+Z** undoes a move or arrangement. **Ctrl+Shift+Z** redoes it. Loading another topology clears this history.
- **Inventory** sorts and pages through the matching resources. Select two rows to compare captured properties or trace a path.
- Open a resource to inspect its properties, copy its ID, follow a connection, or move backward and forward through inspected resources. A resource JSON report includes all its recorded connections, including those outside the current filter.
- **Focus connections** shows a resource and its neighbors in either direction. Choose **2 hops** to include their neighbors. **Pin** keeps a resource in the overview. Use **Pinned** to isolate your shortlist. Save topology JSON to keep pins across sessions.

### Find resources

Press **/** to search and **Enter** to inspect the first match. Terms combine, quotes group words, and a leading minus excludes a match.

| Search | Result |
| --- | --- |
| `type:ec2 -name:worker` | EC2 instances whose names omit “worker” |
| `name:"app subnet"` | Resources named with this phrase |
| `region:us-east-1 detail:medium` | Resources with “medium” in the captured properties |
| `links:>=2` | Resources with two or more connections in the original graph |
| `id:sample-api` | An ID containing “sample-api” |

Open **Filters** with **Ctrl+Shift+F** for a live count, resource types, regions, and up to 40 named views. Saved views keep the query, selected types, and regions on this device. They apply to any loaded topology and clear the previous focus. **Clear filters** restores the whole graph.

### Export and reopen

**Export** uses every matching result, including resources outside the viewport and on other inventory pages.

| Format | Contents |
| --- | --- |
| PNG | Current layout and theme, with sample and filtered views identified |
| Topology JSON | Resource properties, connections, scan metadata, positions, label setting, and pins |
| Mermaid | Editable `.mmd` flowchart with names, types, and relationships |
| Resource CSV | Resource names, IDs, types, regions, and profiles |
| Connections CSV | Matching relationships and their endpoints |

Choose **Open topology JSON** from the diagram title or press **Ctrl+O** in Topology. This also accepts native version 1 saved scans. The importer supports up to 32 MiB, 10,000 resources, and 40,000 connections. It checks the file before replacing the current diagram. Files open locally and stay separate from AWS scan history.

A filtered file retains its partial status after reopening and re-exporting. Omitted resources cannot be treated as confirmed deletions. Review exports before sharing. Names, IDs, properties, profile names, region codes, and relationships can reveal infrastructure details.

## Analyze

Analysis uses the full loaded topology, including resources hidden by search. The graph reflects AWS configuration. It cannot establish network reachability, observed traffic, or the likelihood of an outage.

- **Trace a path** finds a shortest chain of recorded relationships. Optionally follow edge direction or exclude intermediate resources. Download the trace, show the path on the canvas, or open just that path in Planner.
- **Compare resources** puts captured properties side by side. Show differences only or export the complete comparison as JSON.
- **Connection groups** groups resources connected in either direction. Pick a group or show all isolated resources on the canvas.
- **Simulate removal** ranks resources by how many others would lose their connection to a chosen anchor if each resource were removed on its own. It checks alternate paths in both directions and excludes resources already disconnected from the anchor. **Removal impact** lists the removals that disconnect at least one other resource. Select a row to inspect the affected resources, show them on the canvas, or download that simulation. **Download ranking** includes every connected candidate, even those with zero impact. Missing relationships in partial scans or filtered files can change the ranking.
- **Review plan coverage** matches imported services to scanned resources by profile, region, resource identity, and registered IP target Availability Zone. Search the results or download full coverage. Unmatched imports with incomplete inventory or uncertain registration identity appear under **Could not verify**. Reimport a scan to capture zone information missing from older plans.

### Find an alternate path

In the **Web application** sample, trace from **API server** to **Queue worker**. Choose **Exclude** beside **App subnet**. The shortest remaining path goes through **App access**. Excluding that resource too leaves no recorded path between the two servers.

Select an excluded name to include it again, or use **Clear exclusions** to restore several at once. Swapping endpoints keeps exclusions. Choosing a new endpoint clears them. Only the displayed path goes to the canvas or Planner. The trace download lists exclusions separately.

## Scan AWS on desktop

Open **Scan sources**, choose a profile and up to 50 regions, then select **Scan AWS**. The scanner processes at most three regions at a time. You can cancel while discovery is running. Opening scan sources requests enabled regions for the selected profile. You can enter region codes manually if that lookup fails.

### Inventory coverage

| Service | Regional inventory |
| --- | --- |
| EC2 and VPC | VPCs, subnets, EC2 instances, security groups, internet gateways, NAT gateways, egress-only internet gateways, gateway and interface endpoints, VPC peering, route tables, Transit Gateways, attachments, Transit Gateway route tables, and discovered routes |
| RDS | DB instances. Cluster-level inventory is outside the scan. |
| Elastic Load Balancing v2 | Application and Network Load Balancers, listeners, default actions, rules and conditions, target groups, health checks, and registered instance, IP, Lambda, and ALB targets. Gateway Load Balancers are excluded. |

A relationship requires both endpoints to be present. A subnet without an explicit route-table association uses its VPC's main route table. Load-balancing paths run from the load balancer through a listener, rule, and target group to a registered target. Only forward actions create target-group routing links.

If a call fails, awsome retains successful pages and regions and marks incomplete inventory. Comparisons omit scopes incomplete in either scan and ignore changes in AWS response ordering for routes and target registrations. When all primary inventory calls fail in every region, the app reports an error and keeps the previous diagram visible.

### Saved scans

Successful scans are saved locally. **History** groups them by profile and region set. Switch between resource and connection counts, select a bar to inspect a scan, or export the source history as CSV. Open a saved scan offline without changing the profile and regions selected for the next scan.

**Compare with canvas** compares different scans of the same profile and region set in chronological order. Repeated scans automatically compare against the most recent saved scan for that source.

Under **Scan sources → Saved scans**, search by profile, region, or local capture time. **Storage** previews the exact scans a cleanup would remove. Choose how many recent scans to keep per profile and region set. The app rechecks the candidate list before deletion.

## Planner

![An editable architecture in the awsome planner](assets/planner.png)

Start from a blank canvas, choose one of nine templates, or select **Plan from full scan**, **Plan from filtered results**, or **Plan from file**. Choose whether to create a new architecture, add to the current one, or replace its canvas. Adding skips matching source identities. Filtered imports include supported resources across all matching inventory pages.

Press **0** to fit the architecture. It stays in view as you resize the window or toggle the side panels. Pan or zoom to keep a custom view.

1. Search the 64-service library and star favorites. Click or drag a service onto the canvas. Adjust its name, size, and notes in the editor.
2. Press **C** for Connect. Click a source and destination, drag between them, or press Enter on each focused service. Click a connection to edit its label in service details. Press Enter to save or Esc to revert. You can reverse a manual link when there is no return link. Press **V** to return to Select.
3. Shift-click or Shift-drag to select a group. Drag it, align it in a row or column, or nudge with arrow keys. Hold Shift to move 20 pixels. **Ctrl+A** selects all services.
4. **Ctrl+D** duplicates a selection. **Ctrl+C** and **Ctrl+V** transfer designs between plans, including notes and internal connections. Copies omit imported resource identities. The planner clipboard stays in memory until the app reloads or closes.
5. **Ctrl+F** finds services by name, product, note, or resource ID. Use the unconnected filter to find services without links.

Plans autosave locally. **File → Duplicate architecture** preserves IDs so **Compare architecture** can show changes to services, notes, and connections while ignoring layout changes. Editing a plan leaves AWS and the original scan untouched.

**File** exports a restorable JSON document, self-contained SVG, PNG, Mermaid flowchart, or Markdown report. Markdown includes service notes and relationship tables. Smaller diagrams also include a Mermaid block. JSON uses the `graphivo/planning-document` version 1 schema. **Ctrl+O** opens a plan or Terraform JSON in Planner. Importing an existing document ID requires confirmation before replacement.

### Import a Terraform plan

Run these commands in a Terraform project.

```bash
terraform plan -out=topology.tfplan
terraform show -json topology.tfplan > topology.tfplan.json
```

In Planner, choose **File → Import JSON**. Review managed HashiCorp AWS resource deletions, replacements, updates, and creations. The review includes unsupported AWS resource types and excludes reads, unchanged resources, data sources, and other providers. Terraform delete-and-create, create-and-delete, and create-and-forget actions count as replacements.

**Export change summary** saves action groups, addresses, and the incomplete flag even for deletion-only plans or plans that exceed the editor limits. **Import architecture** creates a new local architecture when supported services fit. Cancel to leave the current document unchanged.

The importer uses the proposed state in Terraform plan JSON 1.x. It supports common AWS networking, compute, storage, database, messaging, and load-balancing resources, including modules. Links come from known IDs and configuration references. **Terraform reference** indicates a dependency whose planned value was unknown. Variables, module outputs, external resources, and ambiguous references may produce incomplete relationships.

Protect the original plan JSON. It may contain sensitive values. The review stays in memory. Saved plans include addresses, types, and derived relationships and omit raw Terraform values and outputs. Addresses can include project-specific names.

## AWS profiles and permissions

The Rust companion reads profile names from `~/.aws/config` and `~/.aws/credentials`. Override them with `AWS_CONFIG_FILE` and `AWS_SHARED_CREDENTIALS_FILE`. The default profile can use the AWS SDK's standard credential chain. Region lookup falls back to `us-east-1` if no profile region is configured.

Live discovery uses read-only APIs. Grant the operations needed for the inventory you want to inspect.

| Service | Operations |
| --- | --- |
| EC2 | `DescribeRegions`, `DescribeVpcs`, `DescribeSubnets`, `DescribeInstances`, `DescribeSecurityGroups`, `DescribeInternetGateways`, `DescribeNatGateways`, `DescribeRouteTables`, `DescribeVpcEndpoints`, `DescribeVpcPeeringConnections`, `DescribeEgressOnlyInternetGateways`, `DescribeTransitGateways`, `DescribeTransitGatewayAttachments`, `DescribeTransitGatewayRouteTables`, `SearchTransitGatewayRoutes` |
| RDS | `DescribeDBInstances` |
| Elastic Load Balancing v2 | `DescribeLoadBalancers`, `DescribeTargetGroups`, `DescribeListeners`, `DescribeRules`, `DescribeTargetHealth` |

## Local data

- Plans, saved filters, service favorites, and theme preferences use local storage in the desktop app or current browser. Export important designs as JSON backups.
- Native scan JSON and summaries live in `~/.local/share/com.basil.awsome.electron` or `$XDG_DATA_HOME/com.basil.awsome.electron` on Linux. Protect this directory as you would exported inventory.
- On first launch, Electron imports valid scans and plans from the earlier Tauri app. Existing Electron entries win ID conflicts and original data stays in place. Unreadable entries are isolated so the rest of the library remains available.

## Development

Use Node.js 22 and npm. The desktop app also requires Rust stable and Cargo. In a clone of this repository, run the following commands.

```bash
npm ci
npm start
```

The first start builds the Rust companion, launches Vite on port 5173, and opens Electron. On Windows, install [Rust via rustup](https://rustup.rs/) and the Microsoft C++ build tools with the Windows SDK. Restart PowerShell after installation.

For the offline browser workspace, use `npm run dev:web` after installing dependencies. The browser supports sample topologies, local files, and Planner. AWS discovery and native scan history require Electron.

`npm run build:web` produces the frontend in `dist/`. On Linux, `npm run build -- --publish never` packages the frontend, Electron, and Rust companion into a Debian package in `release/`.

### Checks

```bash
npm test
npm run build:web
npm run test:ui
cargo fmt --manifest-path native/Cargo.toml --all -- --check
CARGO_TARGET_DIR=src-tauri/target CARGO_BUILD_JOBS=1 cargo test --manifest-path native/Cargo.toml --release --locked
```

After building the Linux package, run `npm run test:desktop` in a graphical session. On a headless runner use `xvfb-run -a npm run test:desktop`. This launches the packaged app in a temporary home, verifies local persistence, and compares two synthetic snapshots through the Rust process.

The UI checks use installed Chrome, local examples, and a simulated desktop bridge. For Chromium, set `AWSOME_CHROMIUM=/usr/bin/chromium` or the path to your executable.

One optional live test requires a read-only AWS profile and at least two regions. Set `AWSOME_SMOKE_PROFILE` to choose a profile other than `default`.

```bash
AWSOME_SMOKE_REGIONS=ap-southeast-1,ap-southeast-2 \
CARGO_TARGET_DIR=src-tauri/target \
cargo test --manifest-path native/Cargo.toml --release --locked tests::live_multi_region_inventory_smoke -- --ignored
```

GitHub Actions checks the app on Ubuntu, builds the Debian package, opens the installed app in a virtual display, and uploads the package as a workflow artifact.

### Project layout

| Directory | Purpose |
| --- | --- |
| `src/` | React workspace, Cytoscape renderer, and planning logic |
| `native/` | Rust inventory and snapshot backend |
| `electron/` | Main process and preload bridge |
| `public/assets/` | AWS service icons |
| `src-tauri/` | Earlier Tauri sources and shared Rust build target |

[MIT License](../LICENSE)
