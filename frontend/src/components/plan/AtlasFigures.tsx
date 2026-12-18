import type { PlanNode } from '../../types/planscope';
import { formatMs, getOperatorFamily } from '../../utils/planSemantics';

// Static contour artwork for the editorial masthead.
export function ContourFigure() {
  const contours = Array.from({ length: 24 }, (_, ring) => {
    const points = Array.from({ length: 151 }, (_, step) => {
      const a = (step / 150) * Math.PI * 2;
      const r = 19 + ring * 7.5;
      const ripple = 1 + .15 * Math.sin(3 * a + ring * .035) + .09 * Math.cos(5 * a - .6);
      const x = 226 + r * 1.48 * ripple * Math.cos(a) + ring * .8;
      const y = 118 + r * .71 * ripple * Math.sin(a);
      return `${step ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return points.join(' ') + ' Z';
  });
  return <svg className="atlas-contours" viewBox="0 0 460 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g fill="none" stroke="currentColor" strokeWidth=".9">{contours.map((d, i) => <path key={i} d={d} opacity={i % 5 === 0 ? .95 : .5} />)}</g>
    <g stroke="currentColor" strokeWidth="1.2" fill="none"><path d="M219 113h14m-7-7v14" /><circle cx="226" cy="113" r="12" /></g>
  </svg>;
}

type Point = { node: PlanNode; x: number; y: number; children: Point[] };

// A bounded overview. The full, interactive tree remains available in Query Lab.
export function PlanFigure({ root }: { root: PlanNode }) {
  let leaf = 0;
  let maxDepth = 0;
  function place(node: PlanNode, depth: number): Point {
    maxDepth = Math.max(maxDepth, depth);
    const children = depth < 3 ? node.children.slice(0, 2).map(child => place(child, depth + 1)) : [];
    const x = children.length ? (children[0].x + children[children.length - 1].x) / 2 : leaf++;
    return { node, x, y: depth, children };
  }
  const tree = place(root, 0);
  const width = Math.max(320, leaf * 124 + 16);
  const height = (maxDepth + 1) * 72 + 12;
  const px = (x: number) => leaf === 1 ? width / 2 : 62 + x * (width - 124) / (leaf - 1);
  const nodes: Point[] = [];
  const edges: string[] = [];
  function collect(point: Point) {
    nodes.push(point);
    point.children.forEach(child => {
      const x1 = px(point.x), y1 = 12 + point.y * 72 + 42;
      const x2 = px(child.x), y2 = 12 + child.y * 72;
      const mid = (y1 + y2) / 2;
      edges.push(`M${x1} ${y1} V${mid} H${x2} V${y2}`);
      collect(child);
    });
  }
  collect(tree);
  return <div className="atlas-diagram-scroll"><svg className="atlas-diagram" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Execution plan preview, starting with ${root.nodeType}. Open Query Lab for the full interactive plan.`}>
    <g className="atlas-diagram-edges">{edges.map((d, i) => <path key={i} d={d} />)}</g>
    {nodes.map(({ node, x, y }) => {
      const label = node.nodeType.length > 17 ? node.nodeType.slice(0, 16) + '…' : node.nodeType;
      return <g key={node.id} className={`atlas-diagram-node atlas-diagram-${getOperatorFamily(node.nodeType)}`} transform={`translate(${px(x) - 57},${12 + y * 72})`}>
        <title>{node.nodeType}</title><rect width="114" height="42" rx="5" />
        <path className="atlas-node-rule" d="M0 8 V34" />
        <text x="9" y="17" className="atlas-diagram-label">{label}</text>
        <text x="9" y="32" className="atlas-diagram-time">{formatMs(node.actualTotalTimeMs)}</text>
      </g>;
    })}
  </svg></div>;
}

