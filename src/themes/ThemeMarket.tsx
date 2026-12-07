import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronRight, Moon, Search, Settings2, Sun, X } from 'lucide-react';
import type { AppData, ThemeAtmosphere, ThemeId, WallpaperItem } from '../types';
import { themeAccentFor, themeAtmosphere, themeOption, themes } from '../themes';
import type { ThemeOption } from '../themes';
import { ThemePreview } from './ShellContext';

export type ThemeMarketProps = {
  data: AppData;
  wallpapers: WallpaperItem[];
  onClose: () => void;
  onChange: (theme: ThemeId) => void;
  onAccent: (color?: string) => void;
  onPaint: (key: 'background' | 'text', color?: string) => void;
  onPaintReset: () => void;
  onAtmosphere: (atmosphere: ThemeAtmosphere) => void;
  onWallpaperUpload: (file: File) => Promise<void>;
  onWallpaperSelect: (id: string) => void;
  onWallpaperDelete: (id: string) => Promise<void>;
  onWallpaperReset: () => void;
  onDockSettings: () => void;
  onAppearance: (appearance: 'light' | 'dark') => void;
};

const categories = ['全部', '经典布局', '沉浸场景', '效率导航'] as const;

function ThemeDetailSettings({ theme, data, wallpapers, ...props }: { theme: ThemeOption } & Omit<ThemeMarketProps, 'onClose'>) {
  const atmosphere = themeAtmosphere(theme, data.preferences.atmospheres);
  const wallpaperChoice = data.preferences.muralWallpapers?.[theme.id];
  const customWallpaper = wallpaperChoice && wallpaperChoice !== 'daily' ? wallpaperChoice : undefined;
  const accent = themeAccentFor(theme, data.preferences.accents);
  const customAccent = !!data.preferences.accents?.[theme.id];
  const paint = data.preferences.paints?.[theme.id];
  const customPaint = !!(paint?.background || paint?.text);
  const [uploading, setUploading] = useState(false);
  const [wallpaperError, setWallpaperError] = useState('');
  const [confirmId, setConfirmId] = useState('');
  const confirmTimer = useRef<number | null>(null);
  useEffect(() => () => { if (confirmTimer.current) window.clearTimeout(confirmTimer.current); }, []);
  useEffect(() => { setWallpaperError(''); setConfirmId(''); }, [theme.id]);

  const pickWallpaper = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setWallpaperError('');
    setUploading(true);
    try { await props.onWallpaperUpload(file); }
    catch (reason) { setWallpaperError(reason instanceof Error ? reason.message : '背景上传失败'); }
    finally { setUploading(false); }
  };
  const askDelete = (id: string) => {
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    if (confirmId === id) {
      setConfirmId('');
      props.onWallpaperDelete(id).catch((reason) => setWallpaperError(reason instanceof Error ? reason.message : '删除背景失败'));
      return;
    }
    setConfirmId(id);
    confirmTimer.current = window.setTimeout(() => setConfirmId(''), 3200);
  };
  const labels: Record<ThemeAtmosphere, string> = { none: theme.skin === 'macos' ? '默认桌面' : '无', tide: '潮汐', mural: theme.skin === 'macos' ? '壁纸' : '壁画' };
  const hint = (value: ThemeAtmosphere) => value === 'none' ? (theme.skin === 'macos' ? '主题自带桌面' : '保持主题本色') : value === 'tide' ? '随一天慢慢变化' : (theme.skin === 'macos' ? '每日换一幅壁纸' : '每日换一幅画');

  return <div className="theme-detail-settings">
    <section className="theme-setting-section">
      <div className="theme-setting-heading"><h4>浅色与夜间</h4><small>跟随当前导航页</small></div>
      <div className="theme-appearance-choice">
        <button className={data.preferences.appearance !== 'dark' ? 'active' : ''} onClick={() => props.onAppearance('light')} aria-pressed={data.preferences.appearance !== 'dark'}><Sun size={17} /><span>浅色</span></button>
        <button className={data.preferences.appearance === 'dark' ? 'active' : ''} onClick={() => props.onAppearance('dark')} aria-pressed={data.preferences.appearance === 'dark'}><Moon size={17} /><span>夜间</span></button>
      </div>
    </section>
    <section className="theme-setting-section">
      <div className="theme-setting-heading"><h4>背景与文字</h4><small>仅{theme.name}</small></div>
      <div className="theme-detail-color-grid">
        <label><span>背景颜色</span><span className="theme-color-control"><input type="color" value={paint?.background || theme.themeColor} onChange={(event) => props.onPaint('background', event.target.value)} aria-label={`${theme.name}自定义背景颜色`} /><code>{paint?.background || '跟随主题'}</code></span></label>
        <label><span>文字颜色</span><span className="theme-color-control"><input type="color" value={paint?.text || '#1f2430'} onChange={(event) => props.onPaint('text', event.target.value)} aria-label={`${theme.name}自定义文字颜色`} /><code>{paint?.text || '跟随主题'}</code></span></label>
      </div>
      <p className="theme-setting-hint">两者独立生效：只改背景时文字自动跟随对比度，反之亦然。</p>
      {customPaint && <button className="button-quiet" onClick={props.onPaintReset}>恢复默认背景与文字</button>}
    </section>
    {theme.accentable && theme.defaultAccent && <section className="theme-setting-section">
      <div className="theme-setting-heading"><h4>主色调</h4><small>仅{theme.name}</small></div>
      <div className="theme-detail-swatches">
        {(theme.accentPresets || []).map((color) => <button key={color} type="button" className={`theme-detail-swatch ${accent === color ? 'active' : ''}`} style={{ background: color }} onClick={() => props.onAccent(color)} aria-label={`${theme.name}主色调 ${color}`} aria-pressed={accent === color}>{accent === color && <Check size={16} />}</button>)}
        <label className="theme-custom-color" title="自定义主色调"><input type="color" value={accent || theme.defaultAccent} onChange={(event) => props.onAccent(event.target.value)} aria-label={`${theme.name}自定义主色调`} /><span>自定义</span></label>
        {customAccent && <button className="button-quiet" onClick={() => props.onAccent(undefined)}>恢复默认</button>}
      </div>
    </section>}
    {theme.atmospheres.length > 1 && <section className="theme-setting-section">
      <div className="theme-setting-heading"><h4>氛围</h4><small>仅{theme.name}</small></div>
      <div className="theme-detail-atmospheres">{theme.atmospheres.map((option) => <button key={option} type="button" className={atmosphere === option ? 'active' : ''} onClick={() => props.onAtmosphere(option)} aria-pressed={atmosphere === option} title={hint(option)}><span className={`theme-atmo-thumb atmo-${option} atmo-skin-${theme.skin}`} aria-hidden="true" /><span><strong>{labels[option]}</strong><small>{hint(option)}</small></span>{atmosphere === option && <Check size={15} />}</button>)}</div>
    </section>}
    {atmosphere === 'mural' && <section className="theme-setting-section">
      <div className="theme-setting-heading"><h4>{theme.skin === 'macos' ? '桌面壁纸' : '壁画背景'}</h4><small>{customWallpaper ? '已选图库壁纸' : '每日自动更新'}</small></div>
      <div className="theme-detail-wallpapers">
        <button className={`theme-wallpaper-choice theme-wallpaper-daily ${!customWallpaper ? 'active' : ''}`} onClick={props.onWallpaperReset} aria-pressed={!customWallpaper}>每日</button>
        {wallpapers.map((item) => <span className={`theme-wallpaper-choice ${customWallpaper === item.id ? 'active' : ''}`} key={item.id}>
          <button className="theme-wallpaper-pick" onClick={() => props.onWallpaperSelect(item.id)} aria-pressed={customWallpaper === item.id} title={item.name}><img src={item.url} alt={item.name} loading="lazy" decoding="async" /></button>
          <button className={`theme-wallpaper-delete ${confirmId === item.id ? 'confirm' : ''}`} onClick={() => askDelete(item.id)} aria-label={confirmId === item.id ? `确认删除 ${item.name}` : `删除 ${item.name}`} title={confirmId === item.id ? '再点一次删除' : '删除'}>{confirmId === item.id ? '确认' : <X size={13} />}</button>
        </span>)}
        <label className={`theme-wallpaper-choice theme-wallpaper-upload ${uploading ? 'busy' : ''}`} title={uploading ? '正在上传…' : '上传新的壁画'}><input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={uploading} onChange={(event) => void pickWallpaper(event.target)} aria-label="上传壁画背景" /><span>{uploading ? '…' : '+'}</span></label>
      </div>
      {wallpaperError && <p className="theme-wallpaper-error" role="alert">{wallpaperError}</p>}
      <p className="theme-setting-hint">图库 {wallpapers.length}/24 张 · 点缩略图切换；仅当前主题使用，最大 12MB。</p>
    </section>}
    {theme.skin === 'macos' && <section className="theme-setting-section theme-setting-dock">
      <div><h4>Dock 常驻应用</h4><p>挑选常用网站，调整它们在 Dock 中的顺序。</p></div><button className="button-secondary" onClick={props.onDockSettings}><Settings2 size={16} />管理 Dock</button>
    </section>}
  </div>;
}

export default function ThemeMarket(props: ThemeMarketProps) {
  const activeTheme = themeOption(props.data.preferences.theme) || themes[0];
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof categories)[number]>('全部');
  const [detailId, setDetailId] = useState<ThemeId | ''>('');
  const [detailRequested, setDetailRequested] = useState(false);
  const detail = detailRequested && detailId ? (themeOption(detailId) || activeTheme) : null;
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(props.onClose);
  useEffect(() => { onCloseRef.current = props.onClose; }, [props.onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousPadding = root.style.paddingRight;
    const gap = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    if (gap > 0) root.style.paddingRight = `${gap}px`;
    closeRef.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCloseRef.current(); return; }
      if (event.key !== 'Tab') return;
      const nodes = panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]');
      if (!nodes?.length) return;
      const visible = [...nodes].filter((node) => node.getClientRects().length);
      const first = visible[0];
      const last = visible[visible.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keydown, true);
    return () => {
      root.style.overflow = previousOverflow;
      root.style.paddingRight = previousPadding;
      document.removeEventListener('keydown', keydown, true);
      previousFocus?.focus();
    };
  }, []);

  const choose = (id: ThemeId) => {
    setDetailId(id);
    props.onChange(id);
  };
  const openDetail = (id: ThemeId) => { setDetailId(id); setDetailRequested(true); };
  const filtered = themes.filter((theme) => (category === '全部' || theme.category === category) && `${theme.name} ${theme.description} ${theme.navigation}`.toLowerCase().includes(query.trim().toLowerCase()));
  const countFor = (value: (typeof categories)[number]) => value === '全部' ? themes.length : themes.filter((theme) => theme.category === value).length;

  let body: ReactNode;
  if (detail) {
    const selected = props.data.preferences.theme === detail.id;
    body = <div className="theme-detail-layout">
      <button className="theme-detail-back button-quiet" onClick={() => { setDetailRequested(false); setDetailId(''); }}><ArrowLeft size={16} />全部主题</button>
      <div className="theme-detail-summary">
        <ThemePreview theme={detail} large />
        <div><span className="theme-card-category">{detail.category}</span><h3>{detail.name}</h3><p>{detail.description}</p><span className="theme-detail-navigation">{detail.navigation}</span></div>
        <button className="button-primary" disabled={selected} onClick={() => props.onChange(detail.id)}>{selected ? <><Check size={16} />使用中</> : '使用主题'}</button>
      </div>
      <div className="theme-detail-capabilities">{detail.capabilities.map((capability) => <span key={capability}>{capability}</span>)}</div>
      <ThemeDetailSettings key={detail.id} {...props} theme={detail} />
    </div>;
  } else {
    body = <>
      <div className="theme-market-current">
        <ThemePreview theme={activeTheme} />
        <div><span>当前主题</span><strong>{activeTheme.name}</strong><small>{activeTheme.navigation}</small></div>
        <button className="button-secondary" onClick={() => openDetail(activeTheme.id)}>主题设置<ChevronRight size={15} /></button>
      </div>
      <div className="theme-market-tools">
        <label className="theme-market-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索主题或导航方式…" aria-label="搜索主题" /></label>
        <div className="theme-market-categories" aria-label="主题分类">{categories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)} aria-pressed={category === item}>{item}<b>{countFor(item)}</b></button>)}</div>
      </div>
      <div className="theme-market-scroll">
        <div className="theme-market-grid">{filtered.map((theme) => {
          const selected = props.data.preferences.theme === theme.id;
          return <article className={`theme-market-card ${selected ? 'is-current' : ''}`} key={theme.id}>
            <button className="theme-card-preview" onClick={() => openDetail(theme.id)} aria-label={`查看${theme.name}主题详情`}><ThemePreview theme={theme} />{selected && <span className="theme-current-badge"><Check size={12} />使用中</span>}</button>
            <div className="theme-card-copy"><span className="theme-card-category">{theme.category}</span><h3>{theme.name}</h3><p>{theme.description}</p><small>{theme.navigation}</small></div>
            <footer><button className="button-quiet" onClick={() => openDetail(theme.id)}>详情与设置</button><button className={selected ? 'button-secondary' : 'button-primary'} disabled={selected} onClick={() => choose(theme.id)}>{selected ? '使用中' : '使用主题'}</button></footer>
          </article>;
        })}</div>
        {!filtered.length && <div className="theme-market-empty"><Search size={24} /><p>没有找到匹配的主题，换个关键词试试。</p></div>}
      </div>
    </>;
  }

  return createPortal(<div className="theme-market-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose(); }}>
    <section ref={panelRef} className="theme-market-panel" role="dialog" aria-modal="true" aria-label="主题商城">
      <header className="theme-market-head"><div><span>THEME GALLERY</span><h2>{detail ? '主题详情' : '主题商城'}</h2><p>{detail ? '每种导航方式，都有自己的个性与设置。' : '不只是换一种颜色，也可以选择另一种使用导航的方式。'}</p></div><button ref={closeRef} className="icon-button" onClick={props.onClose} aria-label="关闭主题商城"><X size={21} /></button></header>
      {body}
    </section>
  </div>, document.body);
}
