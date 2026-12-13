// Set VITE_SHOW_DEMO=false and rebuild to remove the sample and its links.
export function DemoLink() {
  if (import.meta.env.VITE_SHOW_DEMO === 'false') return null;
  return <a className="demo-entry" href="/demo.html">
    <span><strong>Explore November 2026</strong><small>150 sample invoices · Stock · Month-end closing</small></span>
    <span aria-hidden="true">↗</span>
  </a>;
}
