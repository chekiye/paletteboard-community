import { Activity, ArrowUpRight, ChevronRight, Focus, Globe2, Leaf, Maximize, Moon, Network, Palette, Plus, Search, Settings2, SlidersHorizontal, Sparkles, Sun, Type } from 'lucide-react';
import { MobileMenuButton } from '../../components/Sidebar';
import Sidebar from '../../components/Sidebar';
import MacDock from '../../components/MacDock';
import MacLaunchpad from '../../components/MacLaunchpad';
import MacDockSettings from '../../components/MacDockSettings';
import ManagePanel from '../../components/ManagePanel';
import ServiceHealthPage from '../../components/ServiceHealthPage';
import { LinkCard, LinkGrid } from '../../components/LinkCard';
import { WidgetLibrary } from '../../components/WidgetLibrary';
import FontSizePicker, { fontScaleLabel } from '../../components/FontSizePicker';
import NetworkPicker from '../../components/NetworkPicker';
import { WelcomePanel } from '../../components/WelcomePanel';
import { networkPreferenceLabel } from '../../network';
import { ThemePreview, useThemeShell } from '../ShellContext';
import ThemeSceneHost from '../ThemeSceneHost';
import { themeOption } from '../../themes';

/** Shared chrome and the unchanged classic layout. Scenes replace only WorkspaceBody. */
export default function WorkspaceShell({ version }: { version: string }) {
  const shell = useThemeShell();
  const { data } = shell;
  const theme = themeOption(data.preferences.theme) || themeOption('fresh')!;
  const isMac = theme.skin === 'macos';
  const isScene = theme.layout === 'scene';
  const macNavigate = (id: string) => {
    if (id === 'launchpad') { shell.onLaunchpad(true); return; }
    shell.onNavigate(id);
  };
  return <div className={`app-shell ${data.preferences.sidebarCollapsed ? 'sidebar-is-collapsed' : ''} ${shell.zen ? 'zen-mode' : ''}`}>
    {!isMac && !isScene && <Sidebar data={data} selected={shell.selected} health={shell.health} onSelect={shell.onSelect} mobileOpen={shell.mobileOpen} onMobileClose={() => shell.onMobile(false)} onGroupSettings={shell.onEditGroup} collapsed={data.preferences.sidebarCollapsed} onCollapse={() => shell.onSave({ ...data, preferences: { ...data.preferences, sidebarCollapsed: !data.preferences.sidebarCollapsed } })} />}
    <div className="main-shell">
      <header className="topbar">{isMac ? <div className="mac-menu-brand"><strong>{data.preferences.title || '我的导航'}</strong><button onClick={() => macNavigate('workspace')}>桌面</button><button onClick={() => shell.onLaunchpad(true)}>启动台</button></div> : !isScene && <MobileMenuButton onClick={() => shell.onMobile(true)} />}<button className="global-search" onClick={shell.onOpenSearch}><Search size={18} /><span>搜索项目、分组，或输入网址…</span><kbd>Ctrl K</kbd></button><div className="topbar-actions"><span className="personal-tag"><i />PERSONAL SPACE</span><div className="topbar-buttons"><div className="network-control" ref={shell.networkControlRef}><button className={`network-mode-toggle ${shell.networkMode}`} data-tooltip={networkPreferenceLabel(shell.networkPreference, shell.detectedNetwork)} aria-label={networkPreferenceLabel(shell.networkPreference, shell.detectedNetwork)} aria-expanded={shell.networkOpen} aria-haspopup="dialog" onClick={() => { shell.onNetwork(!shell.networkOpen); shell.onTheme(false); shell.onFont(false); }}>{shell.networkMode === 'public' ? <Globe2 size={18} /> : <Network size={18} />}</button>{shell.networkOpen && <NetworkPicker preference={shell.networkPreference} detected={shell.detectedNetwork} onChange={shell.onNetworkPreference} onClose={() => shell.onNetwork(false)} />}</div><div className="theme-control" ref={shell.themeControlRef}><button className={`icon-button theme-button ${shell.themeOpen ? 'active' : ''}`} title="切换主题" aria-label="切换主题" aria-expanded={shell.themeOpen} aria-haspopup="dialog" onClick={() => { shell.onTheme(!shell.themeOpen); shell.onNetwork(false); shell.onFont(false); }}><Palette size={18} /></button></div><button className={`icon-button night-button ${data.preferences.appearance === 'dark' ? 'active' : ''}`} title={data.preferences.appearance === 'dark' ? '切换为浅色模式' : '夜间模式'} aria-label={data.preferences.appearance === 'dark' ? '切换为浅色模式' : '夜间模式'} onClick={shell.onToggleAppearance}>{data.preferences.appearance === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button><div className="font-control" ref={shell.fontControlRef}><button className={`icon-button font-button ${shell.fontOpen ? 'active' : ''}`} title={`字号 · ${fontScaleLabel(data.preferences.fontScale)}`} aria-label="调整字号" aria-expanded={shell.fontOpen} aria-haspopup="dialog" onClick={() => { shell.onFont(!shell.fontOpen); shell.onTheme(false); shell.onNetwork(false); }}><Type size={18} /></button>{shell.fontOpen && <FontSizePicker value={data.preferences.fontScale || 4} onChange={shell.onChangeFont} onClose={() => shell.onFont(false)} />}</div><button className={`icon-button zen-button ${shell.zen ? 'active' : ''}`} title={shell.zen ? '退出禅模式 (Esc)' : '禅模式 (Ctrl+Shift+Z)'} aria-label={shell.zen ? '退出禅模式' : '禅模式 (Ctrl+Shift+Z)'} onClick={shell.onZen}><Focus size={18} /></button><button className="mode-button" onClick={() => shell.onMode('minimal')} title={isMac ? '专注模式' : '极简模式'} aria-label={isMac ? '专注模式' : '极简模式'}><Maximize size={16} /></button><button className="icon-button settings-button" title="偏好与管理" aria-label="偏好与管理" onClick={() => shell.onManage({ tab: 'preferences' })}><Settings2 size={19} /></button></div></div></header>
      {isScene ? <ThemeSceneHost id={theme.id} /> : <ClassicWorkspace version={version} />}
    </div>
    {shell.searchNode}
    {shell.helpNode}
    {shell.manage && <ManagePanel key={`${shell.manage.tab}-${shell.manage.groupId || ''}-${shell.manage.editLinkId || ''}-${shell.manage.editGroupId || ''}`} data={data} initialTab={shell.manage.tab} initialGroupId={shell.manage.groupId} initialEditLinkId={shell.manage.editLinkId} initialEditGroupId={shell.manage.editGroupId} onSave={shell.onSave} onClose={() => shell.onManage(null)} onToast={shell.onToast} onOpenTheme={() => { shell.onManage(null); shell.onTheme(true); }} />}
    {shell.zen && <button className="zen-exit" onClick={shell.onZen} title="退出禅模式 (Esc)" aria-label="退出禅模式"><Focus size={16} /><span>退出禅模式</span></button>}
    {shell.conflict && <div className="conflict-warning"><span>其他页面更新过配置，当前编辑尚未保存。</span><button onClick={shell.onReadConflict}>读取最新配置</button></div>}
    {shell.saveFailed && !shell.conflict && <button className="save-warning" onClick={() => shell.onSave(data)}>尚未保存到 NAS · 点击重试</button>}
    {shell.toastNode}
    {shell.petNode}
    {isMac && <><MacDock data={data} statuses={shell.statuses} networkMode={shell.networkMode} onNavigate={macNavigate} onOpen={shell.onOpen} onEditLink={shell.onEditLink} onSave={shell.onSave} onSettings={() => shell.onDockSettings(true)} />{shell.launchpadOpen && <MacLaunchpad data={data} networkMode={shell.networkMode} onClose={() => shell.onLaunchpad(false)} onNavigate={shell.onNavigate} onOpen={shell.onOpen} />}{shell.dockSettingsOpen && <MacDockSettings data={data} onSave={shell.onSave} onClose={() => shell.onDockSettings(false)} />}</>}
  </div>;
}

function ClassicWorkspace({ version }: { version: string }) {
  const shell = useThemeShell();
  const { data } = shell;
  const group = data.groups.find((item) => item.id === shell.selected);
  const groupLinks = group ? data.links.filter((link) => link.groupId === group.id) : [];
  const favoriteLinks = data.links.filter((link) => link.favorite);
  const pinned = data.links.filter((link) => link.pinned);
  const savedLabel = shell.savedAt ? new Date(shell.savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
  const visibleLinks = shell.selected === 'favorites' ? favoriteLinks : groupLinks;
  const visibleOnline = visibleLinks.filter((link) => shell.health[link.id]?.status && shell.health[link.id]?.status !== 'offline').length;
  const visibleOffline = visibleLinks.filter((link) => shell.health[link.id]?.status === 'offline').length;
  const lastInGroup = visibleLinks.map((link) => ({ link, recent: data.recent.find((item) => item.id === link.id) })).filter((item) => item.recent).sort((a, b) => String(b.recent?.visitedAt).localeCompare(String(a.recent?.visitedAt)))[0]?.link.name;
  return <main className="workspace">
    {shell.selected === 'workspace' && <>
      <WelcomePanel data={data} />
      <div className="section-heading"><h2><Sparkles size={17} />我的日常</h2><button className="button-quiet" onClick={() => shell.onLibrary(!shell.libraryOpen)}><Plus size={16} />添加组件</button></div>
      {shell.libraryOpen && <WidgetLibrary data={data} onAdd={shell.onAddWidget} onClose={() => shell.onLibrary(false)} />}
      <div className="widgets-grid">{data.widgets.map(shell.renderWidget)}</div>
      <div className="section-heading quick-heading"><h2>常用入口<span className="section-caption">在手边，也在心上</span></h2><button className="text-button" onClick={() => { shell.onManage({ tab: 'links' }); shell.onSelect('workspace'); }}>管理入口<ChevronRight size={14} /></button></div>
      {pinned.length ? <div className="quick-links">{pinned.map((link) => <LinkCard key={link.id} link={link} theme={data.preferences.theme} status={link.container ? shell.statuses[link.container] : undefined} health={shell.health[link.id]} healthReady={shell.healthReady} statusesReady={shell.statusesReady} showHealth={false} compact style="compact" globalMode={shell.networkMode} onOpen={shell.onOpen} onEdit={() => shell.onEditLink(link)} onDelete={() => shell.onDeleteLink(link)} onSizeChange={(cardSize) => shell.onResizeLink(link, cardSize)} onToggleFavorite={shell.onToggleFavorite} onTogglePinned={shell.onTogglePinned} />)}<button className="quick-add" onClick={() => { shell.onManage({ tab: 'links' }); shell.onSelect('workspace'); }}><Plus size={20} /><span>添加入口</span></button></div> : <div className="empty-state inline"><span>还没有固定常用入口，</span><button className="text-button" onClick={() => { shell.onManage({ tab: 'links' }); shell.onSelect('workspace'); }}>现在添加 <ArrowUpRight size={14} /></button></div>}
      <footer className="workspace-footer"><Leaf size={14} /><span>不追赶世界，只整理自己的日常。</span><span className={`save-indicator ${shell.saveFailed ? 'is-error' : ''}`}>{shell.saveFailed ? '尚未保存' : savedLabel ? `已保存 ${savedLabel}` : '修改会自动保存'}</span><span className="footer-right">v{version} · {data.groups.length} 个分组 · {data.links.length} 个目的地</span></footer>
    </>}
    {(group || shell.selected === 'favorites') && <section className="group-page">
      <div className="group-page-heading"><div><div className="eyebrow">{shell.selected === 'favorites' ? 'SAVED FOR A RAINY DAY' : group?.kind === 'service' ? 'SERVICES & APPLICATIONS' : 'MY BOOKMARK COLLECTION'}</div><h1>{shell.selected === 'favorites' ? '喜欢的，都在这里' : group?.name}<span>。</span></h1><p>{shell.selected === 'favorites' ? '常去的地方，不必每次都寻找。' : group?.description || '收好每一个常用目的地。'}</p></div><span className="group-count">{shell.selected === 'favorites' ? favoriteLinks.length : groupLinks.length}<small>个目的地</small></span></div>
      <div className="group-page-toolbar"><span><SlidersHorizontal size={15} />按你的习惯，自在排列<em className="keyboard-hint"> · ↑↓ 选择 / Enter 打开 / ? 快捷键</em></span><button className="button-secondary" onClick={() => shell.onManage({ tab: 'links', groupId: group?.id })}><Settings2 size={15} />管理{shell.selected === 'favorites' ? '收藏' : '分组'}</button></div>
      <div className={`group-summary ${visibleLinks.length <= 6 ? 'quiet' : ''}`}>{group?.kind === 'service' ? <span><Activity size={14} />{shell.healthReady ? `${visibleOnline} 个在线` : '状态同步中'}{visibleOffline > 0 && <i className="warn">{visibleOffline} 个离线</i>}</span> : <span className="group-summary-count">{visibleLinks.length} 个目的地</span>}<span className="group-recent">{lastInGroup ? `最近访问 · ${lastInGroup}` : '还没有访问记录'}</span><span className="touch-hint">长按卡片可管理</span></div>
      <LinkGrid links={visibleLinks} theme={data.preferences.theme} statuses={shell.statuses} statusesReady={shell.statusesReady} health={shell.health} healthReady={shell.healthReady} onOpen={shell.onOpen} onEditLink={shell.onEditLink} onDeleteLink={shell.onDeleteLink} onResizeLink={shell.onResizeLink} onToggleFavorite={shell.onToggleFavorite} onTogglePinned={shell.onTogglePinned} globalMode={shell.networkMode} showHealth={group?.kind === 'service'} cardStyle={group?.cardStyle || data.preferences.cardStyle} onAdd={() => shell.onManage({ tab: 'links', groupId: group?.id })} />
    </section>}
    {shell.selected === 'service-health' && <ServiceHealthPage data={data} health={shell.health} healthReady={shell.healthReady} healthUpdatedAt={shell.healthUpdatedAt} networkMode={shell.networkMode} onOpen={shell.onOpen} onRefresh={shell.onRefreshHealth} />}
  </main>;
}

export function AppearanceThemeCard({ onOpen }: { onOpen: () => void }) {
  const { data } = useThemeShell();
  const theme = themeOption(data.preferences.theme) || themeOption('fresh')!;
  return <section className="settings-card appearance-theme-card"><div className="appearance-theme-summary"><ThemePreview theme={theme} /><div><h3>{theme.name}</h3><p>{theme.description}</p><small>{theme.navigation}</small></div></div><button className="button-primary" onClick={onOpen}><Palette size={16} />打开主题商城</button><p className="appearance-theme-note">浏览更多导航方式；主色调、氛围、壁纸与主题专属功能在各自详情中设置。</p></section>;
}
