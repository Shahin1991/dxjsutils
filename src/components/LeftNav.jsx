import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AVAILABLE_UTILITIES, CATEGORIES } from '../config/utilities';
import { searchUtilities } from '../utils/searchUtilities';
import { preloadUtility } from '../utils/preload';
import { readJSON, writeJSON } from '../utils/storage';

export function LeftNav({
  view,
  currentUtilityId,
  onSelect,
  onHome,
  onHelp,
  onHow,
  open,
  onClose,
  favorites,
  recents,
  onToggleFavorite,
}) {
  const [query, setQuery] = useState('');
  const [collapsedCats, setCollapsedCats] = useState(() => readJSON('navCollapsed', {}));
  useEffect(() => writeJSON('navCollapsed', collapsedCats), [collapsedCats]);

  // Keep "you are here" in view when a tool is opened from Home, the palette or a link.
  const navRef = useRef(null);
  useEffect(() => {
    navRef.current?.querySelector('.nav-item.active')?.scrollIntoView?.({ block: 'nearest' });
  }, [currentUtilityId, view]);

  const searching = query.trim().length > 0;
  const byId = useMemo(() => Object.fromEntries(AVAILABLE_UTILITIES.map((u) => [u.id, u])), []);
  const favs = favorites.map((id) => byId[id]).filter(Boolean);
  const recent = recents.map((id) => byId[id]).filter((u) => u && !favorites.includes(u.id) && !(view === 'utility' && u.id === currentUtilityId)).slice(0, 4);
  const matches = useMemo(() => searchUtilities(query), [query]);

  const renderItem = (u) => {
    const isFav = favorites.includes(u.id);
    return (
      <div key={u.id} className="nav-row">
        <button
          type="button"
          className={`nav-item ${view === 'utility' && currentUtilityId === u.id ? 'active' : ''}`}
          aria-current={view === 'utility' && currentUtilityId === u.id ? 'page' : undefined}
          onClick={() => onSelect(u.id)}
          onMouseEnter={() => preloadUtility(u.id)}
          onFocus={() => preloadUtility(u.id)}
          title={u.description}
        >
          <span className="nav-icon">{u.icon}</span>
          <span className="nav-label">{u.name}</span>
        </button>
        <button
          type="button"
          className={`nav-star ${isFav ? 'on' : ''}`}
          onClick={() => onToggleFavorite(u.id)}
          aria-label={isFav ? `Remove ${u.name} from favorites` : `Add ${u.name} to favorites`}
          aria-pressed={isFav}
        >
          {isFav ? '★' : '☆'}
        </button>
      </div>
    );
  };

  return (
    <>
      {open && <div className="nav-overlay" onClick={onClose} />}
      <nav ref={navRef} className={`left-nav ${open ? 'open' : 'collapsed'}`} aria-label="Utilities">
        <button type="button" className={`nav-item ${view === 'home' ? 'active' : ''}`} aria-current={view === 'home' ? 'page' : undefined} onClick={onHome}>
          <span className="nav-icon">🏠</span>
          <span className="nav-label">Home</span>
        </button>
        <button type="button" className={`nav-item ${view === 'help' ? 'active' : ''}`} aria-current={view === 'help' ? 'page' : undefined} onClick={onHelp}>
          <span className="nav-icon">❓</span>
          <span className="nav-label">Help</span>
        </button>
        <button type="button" className={`nav-item ${view === 'how-it-works' ? 'active' : ''}`} aria-current={view === 'how-it-works' ? 'page' : undefined} onClick={onHow}>
          <span className="nav-icon">🔒</span>
          <span className="nav-label">How it works</span>
        </button>
        <input
          className="nav-search"
          type="search"
          placeholder="Filter tools…"
          aria-label="Filter tools"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && searching && matches[0]) onSelect(matches[0].id);
            if (e.key === 'Escape') setQuery('');
          }}
        />

        {searching ? (
          <>
            <div className="nav-section-label">Results</div>
            {matches.length === 0 && <div className="nav-empty">No tools match.</div>}
            {matches.map(renderItem)}
          </>
        ) : (
          <>
            {favs.length > 0 && (
              <>
                <div className="nav-section-label">Favorites</div>
                {favs.map(renderItem)}
              </>
            )}
            {recent.length > 0 && (
              <>
                <div className="nav-section-label">Recent</div>
                {recent.map(renderItem)}
              </>
            )}
            {CATEGORIES.map((cat) => {
              const items = AVAILABLE_UTILITIES.filter((u) => u.category === cat);
              const isCollapsed = collapsedCats[cat];
              return (
                <div key={cat}>
                  <button
                    type="button"
                    className="nav-section-toggle"
                    aria-expanded={!isCollapsed}
                    onClick={() => setCollapsedCats((c) => ({ ...c, [cat]: !c[cat] }))}
                  >
                    <span className="nav-caret" aria-hidden="true">{isCollapsed ? '▸' : '▾'}</span> {cat}
                    <span className="nav-count">{items.length}</span>
                  </button>
                  {!isCollapsed && items.map(renderItem)}
                </div>
              );
            })}
          </>
        )}
      </nav>
    </>
  );
}

export default LeftNav;
