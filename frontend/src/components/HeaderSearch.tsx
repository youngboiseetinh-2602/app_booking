import { useEffect, useId, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { navigate, useLocation } from '../lib/router';
import { Icon } from './Icon';
import { getHotels } from '../features/hotels/api';
import type { Hotel } from '../features/hotels/api';
import { errorMessage } from '../lib/api';
import { isFormSearch } from '../features/hotels/search';

type Suggestions = { query: string; status: 'loading' }
  | { query: string; status: 'ready'; hotels: Hotel[] }
  | { query: string; status: 'error'; message: string };

function resultsUrl(keyword: string): string {
  return keyword ? `/dat-phong?${new URLSearchParams({ q: keyword })}` : '/dat-phong';
}

export function HeaderSearch() {
  const location = useLocation();
  const url = new URL(location, window.location.origin);
  const initialValue = isFormSearch(url.searchParams) ? '' : (url.searchParams.get('q') || url.searchParams.get('city') || '').slice(0, 100);
  const [value, setValue] = useState(initialValue);
  const [previousLocation, setPreviousLocation] = useState(location);
  const [open, setOpen] = useState(false);
  const [composing, setComposing] = useState(false);
  const [active, setActive] = useState(-1);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Suggestions>({ query: '', status: 'ready', hotels: [] });
  const id = useId();
  const liveCatalog = url.pathname === '/dat-phong' && !url.searchParams.has('hotelId');
  const keyword = value.trim();
  if (location !== previousLocation) {
    // Sync browser Back/Forward and city links without remounting the focused input.
    setPreviousLocation(location);
    if (initialValue !== keyword) { setValue(initialValue); setActive(-1); }
  }

  useEffect(() => {
    if (!open || composing) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      if (!keyword) { setResult({ query: '', status: 'ready', hotels: [] }); return; }
      getHotels({ keyword, city: '', page: 1 }, controller.signal).then(hotels => {
        if (!controller.signal.aborted) setResult({ query: keyword, status: 'ready', hotels });
      }).catch(error => {
        if (!controller.signal.aborted) setResult({ query: keyword, status: 'error', message: errorMessage(error) });
      });
    }, 300);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [keyword, open, composing, retry]);

  useEffect(() => {
    if (open && !composing && liveCatalog && keyword !== initialValue.trim() && result.query === keyword && result.status === 'ready') {
      // Live typing replaces the URL while preserving caret, focus, scroll and browser history.
      navigate(resultsUrl(keyword), true, { preserveView: true });
    }
  }, [open, composing, liveCatalog, keyword, initialValue, result]);

  const current: Suggestions = result.query === keyword ? result : { query: keyword, status: 'loading' };
  const hotels = current.status === 'ready' ? current.hotels.slice(0, 5) : [];
  const expanded = open && Boolean(keyword);
  const listId = `${id}-suggestions`;
  const activeHotel = active >= 0 ? hotels[active] : undefined;

  useEffect(() => {
    if (expanded && active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [expanded, active, id]);

  function choose(hotel: Hotel): void {
    setOpen(false);
    setValue('');
    setActive(-1);
    navigate(`/khach-san/${encodeURIComponent(hotel.id)}`);
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (composing) return;
    setOpen(false);
    setActive(-1);
    navigate(resultsUrl(keyword));
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing || composing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive(index => {
        if (!hotels.length) return -1;
        if (index < 0) return event.key === 'ArrowDown' ? 0 : hotels.length - 1;
        return (index + (event.key === 'ArrowDown' ? 1 : -1) + hotels.length) % hotels.length;
      });
    } else if (event.key === 'Escape') {
      event.preventDefault(); setOpen(false); setActive(-1);
    } else if (event.key === 'Enter' && expanded && activeHotel) {
      event.preventDefault(); choose(activeHotel);
    }
  }

  return <div className="header-search-shell" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); } }}>
    <form className="header-search" role="search" aria-label="Tìm kiếm khách sạn" onSubmit={submit}>
    <label className="sr-only" htmlFor={id}>Tìm khách sạn</label>
    <Icon name="search" size={18} />
    <input id={id} type="search" role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? listId : undefined} aria-activedescendant={expanded && activeHotel ? `${id}-option-${active}` : undefined}
      placeholder="Nhập để tìm khách sạn, thành phố, địa chỉ" value={value}
      onChange={event => { setValue(event.target.value); setActive(-1); setOpen(true); }}
      onFocus={() => setOpen(true)} onKeyDown={keyDown}
      onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} maxLength={100} autoComplete="off" />
    <button type="submit" aria-label="Tìm khách sạn">Tìm <Icon name="arrow" size={16} /></button>
    </form>
    {expanded && <div className="search-suggestions">
      <div className="suggestion-heading"><span>Gợi ý khách sạn</span><span className="suggestion-keyboard-hint">↑ ↓ chọn · Enter mở</span></div>
      {current.status === 'loading' && <p className="suggestion-message" role="status">Đang tìm khách sạn…</p>}
      {current.status === 'error' && <div className="suggestion-error"><p className="suggestion-message" role="alert">{current.message}</p><button type="button" className="suggestion-retry" onMouseDown={event => event.preventDefault()} onClick={() => { setResult({ query: keyword, status: 'loading' }); setRetry(value => value + 1); }}>Thử lại</button></div>}
      {current.status === 'ready' && !hotels.length && <p className="suggestion-message" role="status">Không tìm thấy khách sạn phù hợp. Thử một từ khóa khác nhé.</p>}
      <div id={listId} role="listbox" aria-label="Khách sạn gợi ý" aria-busy={current.status === 'loading'}>
        {hotels.map((hotel, index) => <button key={hotel.id} id={`${id}-option-${index}`} type="button" role="option" aria-selected={index === active} tabIndex={-1}
          className={index === active ? 'hotel-suggestion active' : 'hotel-suggestion'} onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => choose(hotel)}>
          <span className="suggestion-icon"><Icon name="hotel" size={20} /></span><span className="suggestion-copy"><strong>{hotel.name}</strong><span>{hotel.city} · {hotel.address}</span>{hotel.status === 'INACTIVE' && <small>Tạm ngưng hoạt động</small>}</span><Icon name="arrow" size={16} />
        </button>)}
      </div>
      {current.status === 'ready' && <button type="button" className="suggestion-all" onMouseDown={event => event.preventDefault()} onClick={() => { setOpen(false); setActive(-1); navigate(resultsUrl(keyword)); }}>Xem tất cả kết quả cho “{keyword}” <Icon name="arrow" size={16} /></button>}
    </div>}
  </div>;
}
