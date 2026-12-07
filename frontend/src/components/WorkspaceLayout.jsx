import { useState } from 'react';
import { ChevronDown, PanelLeft } from 'lucide-react';

export default function WorkspaceLayout({ groups, active, onSelect, action, children }) {
  const [expanded, setExpanded] = useState(false);
  const current = groups.flatMap(group => group.sections).find(section => section[0] === active);

  function navigate(key) {
    onSelect(key);
    setExpanded(false);
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="workspace-layout">
      <button type="button" className="workspace-menu" aria-expanded={expanded} aria-controls="workspace-navigation"
        onClick={() => setExpanded(value => !value)}>
        <PanelLeft size={18} aria-hidden="true" /><span>Workspace menu</span><ChevronDown size={16} aria-hidden="true" />
      </button>
      <aside className="workspace-sidebar" data-expanded={expanded}>
        <nav id="workspace-navigation" aria-label="Workspace sections">
          {groups.map(({ label, sections }) => (
            <div className="workspace-nav-group" key={label}>
              <p>{label}</p>
              {sections.map(([key, name, Icon]) => (
                <button key={key} type="button" aria-current={active === key ? 'page' : undefined} onClick={() => navigate(key)}>
                  {Icon && <Icon size={17} aria-hidden="true" />}<span>{name}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="workspace-content">
        <header className="workspace-heading">
          <h1>{current?.[1]}</h1>
          {action && <button type="button" className="workspace-primary" onClick={() => navigate(action.key)}>{action.label}</button>}
        </header>
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  );
}
