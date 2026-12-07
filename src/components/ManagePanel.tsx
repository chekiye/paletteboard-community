import { useCallback, useEffect, useRef, useState } from 'react';
import { Boxes, Check, Code, Copy, Database, Download, ExternalLink, Globe2, GripVertical, Info, KeyRound, LayoutGrid, Link2, LoaderCircle, MessageSquare, Music2, Network, Palette, Plus, RefreshCw, RotateCcw, Scale, ScrollText, Search, Settings, Sparkles, Star, Trash2, Upload, X } from 'lucide-react';
import { clearRuntimeLogs, createGroup, createLink, getBackups, getProxy, getRuntimeLogs, importData, normalizedUrl, restoreBackup, saveProxy, searchEngineOptions, type BackupInfo, type RuntimeLogPayload } from '../api';
import type { AppData, Group, LinkItem, SpaceId } from '../types';
import LinkEditor from './LinkEditor';
import MusicSourcesSettings from './MusicSourcesSettings';
import OnlineLibrary from './OnlineLibrary';
import DockerLibrary from './DockerLibrary';
import { GroupLogo } from './GroupLogo';
import LogoCropDialog from './LogoCropDialog';
import { PasswordPanel } from './PasswordPanel';

type ManageTab = 'appearance' | 'space' | 'groups' | 'links' | 'network' | 'music' | 'backup' | 'logs' | 'account' | 'about';
type ManageProps = { data: AppData; initialTab?: ManageTab | 'preferences'; initialGroupId?: string; initialEditLinkId?: string; initialEditGroupId?: string; onSave: (data: AppData) => void; onClose: () => void; onToast: (text: string) => void; onOpenTheme?: () => void };
const colors = ['#64a47c', '#7b9fc9', '#c6a26c', '#aa94c7', '#c992a5', '#6cafaf'];

export default function ManagePanel({ data, initialTab = 'groups', initialGroupId, initialEditLinkId, initialEditGroupId, onSave, onClose, onToast, onOpenTheme }: ManageProps) {
  // 外观 comes first: it is what a new user changes first and what the gear
  // button is really for. Then groups before links (a link needs a drawer), then
  // network, then the account (already set on first launch), then backups last.
  const [tab, setTab] = useState<ManageTab>(initialTab === 'preferences' ? 'appearance' : (initialTab || 'appearance'));
  const [groupId, setGroupId] = useState(initialGroupId || data.groups[0]?.id || '');
  const [editing, setEditing] = useState<LinkItem | null>(() => { const link = initialEditLinkId ? data.links.find((item) => item.id === initialEditLinkId) : null; return link ? { ...link } : null; });
  const [group, setGroup] = useState<Group | null>(() => { const item = initialEditGroupId ? data.groups.find((entry) => entry.id === initialEditGroupId) : null; return item ? { ...item } : null; });
  const [dragged, setDragged] = useState<string | null>(null);
  const [draggedGroup, setDraggedGroup] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<'online' | 'docker' | 'manual'>(initialEditLinkId ? 'manual' : 'online');
  const [query, setQuery] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoCrop, setLogoCrop] = useState<File | null>(null);
  const [savingLink, setSavingLink] = useState(false);
  const [iconJob, setIconJob] = useState<{ done: number; total: number; filled: number } | null>(null);
  const iconStop = useRef(false);
  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);
  // Lock the page behind the dialog. Without this, a wheel event that lands on
  // the backdrop (the area outside the panel) scrolls the dashboard underneath
  // while the settings sheet sits still — the scroll goes to whatever is under
  // the cursor, and the overlay is not a scroll container.
  useEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousPadding = root.style.paddingRight;
    // Compensate for the vanishing scrollbar so the layout does not shift.
    const gap = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    if (gap > 0) root.style.paddingRight = `${gap}px`;
    return () => { root.style.overflow = previousOverflow; root.style.paddingRight = previousPadding; };
  }, []);
  const needsIcon = (link: LinkItem) => !link.icon || link.icon.startsWith('mdi-');
  const missingIcons = data.links.filter(needsIcon).length;
  const links = data.links.filter((link) => link.groupId === groupId && `${link.name} ${link.url} ${link.lanUrl || ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const serviceGroups = data.groups.filter((item) => item.kind === 'service');
  const bookmarkGroups = data.groups.filter((item) => item.kind === 'bookmark');
  const updateLink = (patch: Partial<LinkItem>) => setEditing((current) => current ? { ...current, ...patch } : current);
  const saveLink = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    const url = normalizedUrl(editing.url);
    const lanUrl = editing.lanUrl?.trim() ? normalizedUrl(editing.lanUrl) : '';
    if (!editing.name.trim() || !url || (editing.lanUrl?.trim() && !lanUrl)) return onToast('请填写项目名称和有效的默认 / 局域网地址');
    let icon = editing.icon;
    const isNewLink = !data.links.some((item) => item.id === editing.id);
    if (isNewLink && needsIcon(editing)) {
      setSavingLink(true);
      try {
        const response = await fetch('/api/icons/suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, name: editing.name }) });
        const result = await response.json();
        if (result?.icon) icon = result.icon;
      } catch { /* A missing icon never blocks saving the link. */ }
      finally { setSavingLink(false); }
    }
    const link = { ...editing, icon, name: editing.name.trim(), url, lanUrl, description: editing.description.trim() };
    onSave({ ...data, links: data.links.some((item) => item.id === link.id) ? data.links.map((item) => item.id === link.id ? link : item) : [...data.links, link], preferences: { ...data.preferences, minimalIds: link.pinned ? [...new Set([...data.preferences.minimalIds, link.id])].slice(0, 8) : data.preferences.minimalIds.filter((id) => id !== link.id) } });
    setEditing(null);
  };
  const fillIcons = async () => {
    const targets = dataRef.current.links.filter(needsIcon);
    if (!targets.length) return onToast('所有项目都已经有图标了');
    iconStop.current = false;
    setIconJob({ done: 0, total: targets.length, filled: 0 });
    const icons = new Map<string, string>();
    let cursor = 0;
    const worker = async () => {
      while (!iconStop.current) {
        const index = cursor++;
        if (index >= targets.length) return;
        const link = targets[index];
        try {
          const response = await fetch('/api/icons/suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: link.url, name: link.name }) });
          const result = await response.json();
          if (result?.icon) icons.set(link.id, result.icon);
        } catch { /* Leave the monogram in place when a site hides its icon. */ }
        setIconJob((job) => job ? { ...job, done: job.done + 1, filled: icons.size } : job);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const current = dataRef.current;
    if (icons.size) onSave({ ...current, links: current.links.map((link) => icons.has(link.id) ? { ...link, icon: icons.get(link.id)! } : link) });
    setIconJob(null);
    onToast(icons.size ? `${iconStop.current ? '已停止，' : ''}补齐了 ${icons.size} 个图标` : '没有抓到新图标，已保留字母缩写');
  };
  const stopFillIcons = () => { iconStop.current = true; };
  const uploadLogo = async (file: Blob, filename: string) => {
    setLogoBusy(true);
    try {
      const response = await fetch(`/api/icons/upload?filename=${encodeURIComponent(filename)}`, { method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setGroup((current) => current ? { ...current, icon: result.icon } : current);
      setLogoCrop(null);
      onToast('分组 Logo 已上传，保存分组后生效');
    } catch (error) {
      onToast(error instanceof Error ? error.message : '上传失败');
    } finally { setLogoBusy(false); }
  };
  const addOnline = (link: LinkItem) => {
    onSave({ ...data, links: [...data.links, link] });
    onToast(`${link.name}已加入${data.groups.find((item) => item.id === groupId)?.name || '分组'}`);
  };
  const saveGroup = (event: React.FormEvent) => {
    event.preventDefault(); if (!group?.name.trim()) return;
    onSave({ ...data, groups: data.groups.some((item) => item.id === group.id) ? data.groups.map((item) => item.id === group.id ? group : item) : [...data.groups, group] });
    setGroupId(group.id); setGroup(null);
  };
  const deleteLink = () => {
    if (!editing) return;
    onSave({ ...data, links: data.links.filter((link) => link.id !== editing.id), recent: data.recent.filter((item) => item.id !== editing.id), preferences: { ...data.preferences, minimalIds: data.preferences.minimalIds.filter((id) => id !== editing.id), dockIds: data.preferences.dockIds.filter((id) => id !== editing.id) } });
    setEditing(null);
  };
  const deleteGroup = () => {
    if (!group) return;
    if (data.links.some((link) => link.groupId === group.id)) return onToast('请先移走或删除这个分组中的项目');
    onSave({ ...data, groups: data.groups.filter((item) => item.id !== group.id) }); setGroup(null);
  };
  const drop = (target: string) => {
    if (!dragged || dragged === target) return;
    const ids = data.links.filter((link) => link.groupId === groupId).map((link) => link.id);
    const from = ids.indexOf(dragged); const to = ids.indexOf(target);
    ids.splice(from, 1); ids.splice(to, 0, dragged);
    const sorted = ids.map((id) => data.links.find((link) => link.id === id)!);
    const others = data.links.filter((link) => link.groupId !== groupId);
    onSave({ ...data, links: [...others, ...sorted] }); setDragged(null);
  };
  const dropGroup = (targetId: string) => {
    if (!draggedGroup || draggedGroup === targetId) return;
    const target = data.groups.find((item) => item.id === targetId);
    const draggedItem = data.groups.find((item) => item.id === draggedGroup);
    if (!target || !draggedItem || target.kind !== draggedItem.kind) { setDraggedGroup(null); return; }
    const groups = [...data.groups];
    const from = groups.findIndex((item) => item.id === draggedGroup);
    const [moved] = groups.splice(from, 1);
    const to = groups.findIndex((item) => item.id === targetId);
    groups.splice(to, 0, moved);
    onSave({ ...data, groups }); setDraggedGroup(null);
  };
  const groupRow = (item: Group) => <button className="group-manage-row" key={item.id} draggable onDragStart={() => setDraggedGroup(item.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => dropGroup(item.id)} onClick={() => setGroup({ ...item })}><GripVertical size={14} className="manage-grip" /><span className="group-manage-logo"><GroupLogo group={item} size={28} /></span><span className="group-manage-text"><strong>{item.name}</strong><small>{item.description || (item.kind === 'service' ? '你的私人服务与应用' : '收好每一个常用目的地')}</small></span><small>{data.links.filter((link) => link.groupId === item.id).length} 项</small></button>;
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={`manage-panel ${editing ? 'is-editing' : ''}`} role="dialog" aria-modal="true" aria-label="导航管理">
      <header className="manage-header"><div><span className="eyebrow">MAKE IT YOURS</span><h2>整理我的小天地</h2></div><button className="icon-button" onClick={onClose} aria-label="关闭管理"><X size={22} /></button></header>
      <div className="manage-tabs"><button className={tab === 'appearance' ? 'active' : ''} onClick={() => setTab('appearance')}><Palette size={16} />外观</button><button className={tab === 'space' ? 'active' : ''} onClick={() => setTab('space')}><LayoutGrid size={16} />我的空间</button><button className={tab === 'groups' ? 'active' : ''} onClick={() => setTab('groups')}><Settings size={16} />分组管理</button><button className={tab === 'links' ? 'active' : ''} onClick={() => setTab('links')}><Link2 size={16} />项目管理</button><button className={tab === 'network' ? 'active' : ''} onClick={() => setTab('network')}><Network size={16} />网络</button><button className={tab === 'music' ? 'active' : ''} onClick={() => setTab('music')}><Music2 size={16} />音乐</button><button className={tab === 'account' ? 'active' : ''} onClick={() => setTab('account')}><KeyRound size={16} />账号与密码</button><button className={tab === 'backup' ? 'active' : ''} onClick={() => setTab('backup')}><Database size={16} />备份与恢复</button><button className={tab === 'logs' ? 'active' : ''} onClick={() => setTab('logs')}><ScrollText size={16} />运行日志</button><button className={tab === 'about' ? 'active' : ''} onClick={() => setTab('about')}><Info size={16} />关于</button></div>
      <div className="manage-body">
        {tab === 'links' && <div className="manage-links">
          <div className="manage-group-sections"><div className="manage-group-block"><div className="manage-group-label">服务与应用</div><div className="manage-group-tabs">{serviceGroups.map((item) => <button key={item.id} className={item.id === groupId ? 'active' : ''} onClick={() => setGroupId(item.id)}>{item.name}<span>{data.links.filter((link) => link.groupId === item.id).length}</span></button>)}</div></div><div className="manage-group-block"><div className="manage-group-label">网址收藏夹</div><div className="manage-group-tabs">{bookmarkGroups.map((item) => <button key={item.id} className={item.id === groupId ? 'active' : ''} onClick={() => setGroupId(item.id)}>{item.name}<span>{data.links.filter((link) => link.groupId === item.id).length}</span></button>)}</div></div></div>
          <div className="manage-list-heading"><label className="manage-search"><Search size={14} /><input placeholder="搜索这个分组…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><div className="manage-heading-actions">{iconJob ? <><button className="button-secondary icon-fill-button" disabled><LoaderCircle className="spin" size={14} />补齐中 {iconJob.done}/{iconJob.total}<small>已得 {iconJob.filled}</small></button><button className="button-secondary" onClick={stopFillIcons}>停止</button></> : <button className="button-secondary icon-fill-button" onClick={() => void fillIcons()} disabled={!missingIcons} title="自动抓取缺失或只有字母缩写的项目 Logo"><Sparkles size={15} />补齐图标<small>{missingIcons}</small></button>}<button className="button-secondary" onClick={() => { setEditing(createLink(groupId)); setAddMode('online'); }}><Plus size={16} />添加项目</button></div></div>
          <div className="manage-link-list">{links.map((link) => <div className="manage-link-row" key={link.id} draggable onDragStart={() => setDragged(link.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => drop(link.id)}><GripVertical size={16} className="manage-grip" /><span className="manage-link-avatar">{link.abbr || link.name.slice(0, 2)}</span><button className="manage-link-name" onClick={() => { setEditing({ ...link }); setAddMode('manual'); }}><strong>{link.name}</strong><small>{link.url}</small></button>{link.lanUrl && <span className="dual-url-badge" title="已配置局域网地址"><Network size={12} />双地址</span>}<button className={`icon-button ${link.favorite ? 'is-favorite' : ''}`} title="收藏" onClick={() => onSave({ ...data, links: data.links.map((item) => item.id === link.id ? { ...item, favorite: !item.favorite } : item) })}><Star size={16} fill={link.favorite ? 'currentColor' : 'none'} /></button><button className={`minimal-toggle ${link.pinned ? 'active' : ''}`} title="显示在极简页" onClick={() => onSave({ ...data, links: data.links.map((item) => item.id === link.id ? { ...item, pinned: !item.pinned } : item), preferences: { ...data.preferences, minimalIds: link.pinned ? data.preferences.minimalIds.filter((id) => id !== link.id) : [...new Set([...data.preferences.minimalIds, link.id])].slice(0, 8) } })}>极简</button></div>)}</div>
        </div>}
        {tab === 'groups' && <div className="manage-groups"><div className="manage-list-heading"><span>服务与网址收藏，分别管理，互不混淆</span></div><section className="manage-group-block"><div className="manage-group-section-heading"><div><strong>服务与应用</strong><small>NAS 服务、面板与日常工具</small></div><button className="button-secondary" onClick={() => setGroup(createGroup('service'))}><Plus size={15} />新建服务分组</button></div><div className="group-manage-list">{serviceGroups.map(groupRow)}</div></section><section className="manage-group-block"><div className="manage-group-section-heading"><div><strong>网址收藏夹</strong><small>网页、PT 站与在线工具</small></div><button className="button-secondary" onClick={() => setGroup(createGroup('bookmark'))}><Plus size={15} />新建网址分组</button></div><div className="group-manage-list">{bookmarkGroups.map(groupRow)}</div></section></div>}
        {tab === 'appearance' && <AppearanceSettings data={data} onSave={onSave} onOpenTheme={onOpenTheme} />}
        {tab === 'space' && <SpaceSettings data={data} onSave={onSave} onToast={onToast} />}
        {tab === 'network' && <NetworkSettings onToast={onToast} />}
        {tab === 'music' && <MusicSourcesSettings onToast={onToast} />}
        {tab === 'backup' && <BackupSettings data={data} onSave={onSave} onToast={onToast} />}
        {tab === 'logs' && <LogSettings onToast={onToast} />}
        {tab === 'account' && <AccountSettings onToast={onToast} />}
        {tab === 'about' && <AboutSettings onToast={onToast} />}
      </div>
      {editing && <div className="editor-layer">{!data.links.some((item) => item.id === editing.id) && <div className="add-mode-tabs"><button className={addMode === 'online' ? 'active' : ''} onClick={() => setAddMode('online')}><Globe2 size={15} />在线网址库</button><button className={addMode === 'docker' ? 'active' : ''} onClick={() => setAddMode('docker')}><Boxes size={15} />Docker 容器库</button><button className={addMode === 'manual' ? 'active' : ''} onClick={() => setAddMode('manual')}><Plus size={15} />手动添加</button></div>}{addMode === 'online' && !data.links.some((item) => item.id === editing.id) ? <OnlineLibrary data={data} groupId={groupId} onAdd={addOnline} /> : addMode === 'docker' && !data.links.some((item) => item.id === editing.id) ? <DockerLibrary data={data} groupId={groupId} onAdd={addOnline} onToast={onToast} /> : <LinkEditor link={editing} groups={data.groups} theme={data.preferences.theme} isNew={!data.links.some((item) => item.id === editing.id)} busy={savingLink} onChange={updateLink} onClose={() => setEditing(null)} onSave={saveLink} onDelete={deleteLink} onToast={onToast} />}{addMode !== 'manual' && !data.links.some((item) => item.id === editing.id) && <button className="icon-button online-close" onClick={() => setEditing(null)} aria-label="关闭添加面板"><X size={19} /></button>}</div>}
      {group && <div className="nested-modal"><form className="edit-form group-edit-form" onSubmit={saveGroup}><div className="edit-form-heading"><h3>分组设置</h3><button type="button" className="icon-button" onClick={() => setGroup(null)}><X size={19} /></button></div><div className="edit-form-body"><label>分组名称<input autoFocus required value={group.name} onChange={(event) => setGroup({ ...group, name: event.target.value })} placeholder="例如：照片与文件" /></label><label>一句描述<input value={group.description} onChange={(event) => setGroup({ ...group, description: event.target.value })} placeholder="这个抽屉里放着什么？" /></label><div className="group-logo-editor"><GroupLogo group={group} size={34} /><div><strong>分组 Logo</strong><small>图标名、图片地址，也可以直接上传</small></div><label className="button-secondary upload-icon">{logoBusy ? '上传中…' : '上传 Logo'}<input type="file" accept=".png,.jpg,.jpeg,.svg,.webp,.ico" disabled={logoBusy} onChange={(event) => { const file = event.target.files?.[0]; if (file) setLogoCrop(file); event.target.value = ''; }} /></label></div><label>Logo 地址或图标名 <span className="label-hint">可填 /api/icons/…、图片 URL、Folder 等</span><input value={group.icon} onChange={(event) => setGroup({ ...group, icon: event.target.value })} placeholder="例如：/api/icons/…png" /></label><label>分组类型<select value={group.kind} onChange={(event) => setGroup({ ...group, kind: event.target.value as Group['kind'] })}><option value="service">服务与应用</option><option value="bookmark">网址收藏夹</option></select></label><label>卡片样式<select value={group.cardStyle || 'global'} onChange={(event) => setGroup({ ...group, cardStyle: event.target.value === 'global' ? undefined : event.target.value as Group['cardStyle'] })}><option value="global">跟随全局样式</option><option value="detailed">详细卡片</option><option value="compact">紧凑列表</option><option value="icons">图标网格</option></select></label><label>分组色彩</label><div className="color-choices">{colors.map((color) => <button type="button" key={color} aria-label={`选择 ${color}`} className={group.color === color ? 'active' : ''} style={{ background: color }} onClick={() => setGroup({ ...group, color })}>{group.color === color && <Check size={15} />}</button>)}</div></div><div className="edit-form-footer">{!data.links.some((link) => link.groupId === group.id) && <button type="button" className="text-danger" onClick={deleteGroup}><Trash2 size={14} />删除分组</button>}<span className="form-spacer" /><button type="button" className="button-secondary" onClick={() => setGroup(null)}>取消</button><button className="button-primary">保存分组</button></div></form>{logoCrop && <LogoCropDialog file={logoCrop} onCancel={() => setLogoCrop(null)} onConfirm={({ blob, filename }) => uploadLogo(blob, filename)} onFallback={(file) => { setLogoCrop(null); void uploadLogo(file, file.name); }} />}</div>}
    </section>
  </div>;
}

/** 外观：身份、默认行为。两张卡共用同一份草稿，底部只有一个保存按钮。 */
function AppearanceSettings({ data, onSave, onOpenTheme }: { data: AppData; onSave: (data: AppData) => void; onOpenTheme?: () => void }) {
  const [pref, setPref] = useState(data.preferences);
  const petOn = pref.pet?.enabled !== false;
  return <div className="settings-page appearance-settings">
    <section className="settings-card">
      <h3>当前主题</h3>
      <p>主题商城集中挑选导航方式；每个主题的专属设置都在它的详情页里。</p>
      <button className="button-primary" onClick={onOpenTheme}>打开主题商城</button>
    </section>
    <section className="settings-card">
      <h3>基本</h3>
      <p>决定这个页面的名字，以及别人怎么称呼你。</p>
      <div className="settings-field-grid">
        <label>导航名称<input value={pref.title} onChange={(event) => setPref({ ...pref, title: event.target.value })} /></label>
        <label>怎么称呼你<input value={pref.name} onChange={(event) => setPref({ ...pref, name: event.target.value })} /></label>
      </div>
    </section>
    <section className="settings-card">
      <h3>默认行为</h3>
      <p>打开页面时的默认模式与搜索方式。</p>
      <div className="settings-field-grid">
        <label>默认搜索引擎<select value={pref.searchEngine} onChange={(event) => setPref({ ...pref, searchEngine: event.target.value as typeof pref.searchEngine })}>{searchEngineOptions(pref.searchEngines).map((engine) => <option key={engine.id} value={engine.id}>{engine.name}</option>)}</select></label>
        <label>默认打开模式<select value={pref.mode} onChange={(event) => setPref({ ...pref, mode: event.target.value as typeof pref.mode })}><option value="workspace">工作台模式</option><option value="minimal">极简模式</option></select></label>
        <label>全局网址卡片<select value={pref.cardStyle} onChange={(event) => setPref({ ...pref, cardStyle: event.target.value as typeof pref.cardStyle })}><option value="detailed">详细卡片 · 描述与状态</option><option value="compact">紧凑列表 · 高密度收纳</option><option value="icons">图标网格 · 快速点击</option></select></label>
      </div>
    </section>
    <section className="settings-card">
      <h3>桌面萌宠</h3>
      <p>一只会陪在页面上的小宠物，可以拖动到任意位置。</p>
      <div className="space-list">
        <div className={`space-row ${petOn ? '' : 'is-hidden'}`}>
          <span className="space-icon"><Sparkles size={15} /></span>
          <div className="space-row-text"><strong>显示桌面萌宠</strong><small>右键萌宠可以换一只、调大小、切换散步模式；触屏设备不显示萌宠。</small></div>
          <button type="button" role="switch" aria-checked={petOn} aria-label="显示桌面萌宠" title={petOn ? '点击隐藏萌宠' : '点击显示萌宠'} className={`space-switch ${petOn ? 'is-on' : ''}`} onClick={() => setPref({ ...pref, pet: { ...(pref.pet || {}), enabled: !petOn } })} />
        </div>
      </div>
    </section>
    <div className="settings-save-bar">
      <button className="button-primary" onClick={() => onSave({ ...data, preferences: pref })}>保存修改</button>
    </div>
  </div>;
}

/** 我的空间：决定侧栏里出现哪些内置板块与分组。
 *  隐藏只影响展示，数据原样保留，重新打开即可恢复。
 *  版式沿用「分组管理」的白卡片行：名称在左、开关固定在最右，一行一项。 */
function SpaceSettings({ data, onSave, onToast }: { data: AppData; onSave: (data: AppData) => void; onToast: (text: string) => void }) {
  const hidden = new Set(data.preferences.hiddenSpaces || []);
  const spaces: { id: SpaceId; name: string; hint: string }[] = [
    { id: 'music-space', name: '音乐空间', hint: '独立的播放与歌单页面' },
    { id: 'favorites', name: '我的收藏', hint: '标了收藏的项目合集' },
    { id: 'service-health', name: '服务管理', hint: '服务在线状态与巡检' },
  ];
  const toggleSpace = (id: SpaceId) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    const list = spaces.map((space) => space.id).filter((spaceId) => next.has(spaceId));
    onSave({ ...data, preferences: { ...data.preferences, ...(list.length ? { hiddenSpaces: list } : { hiddenSpaces: undefined }) } });
  };
  const toggleGroup = (id: string) => {
    onSave({ ...data, groups: data.groups.map((group) => group.id === id ? { ...group, hidden: group.hidden ? undefined : true } : group) });
  };
  // Same anatomy as `.group-manage-row` in 分组管理: one white card per entry,
  // text block flexes, switch pinned to the far right edge.
  const row = (key: string, name: string, hint: string, hiddenNow: boolean, onToggle: () => void, dot?: string) => (
    <div className={`space-row ${hiddenNow ? 'is-hidden' : ''}`} key={key}>
      {dot ? <span className="space-dot" style={{ background: dot }} /> : <span className="space-icon"><LayoutGrid size={15} /></span>}
      <div className="space-row-text"><strong>{name}</strong><small>{hint}</small></div>
      <button type="button" role="switch" aria-checked={!hiddenNow} aria-label={`${hiddenNow ? '显示' : '隐藏'} ${name}`} title={hiddenNow ? '当前已隐藏，点击显示' : '点击隐藏'} className={`space-switch ${hiddenNow ? '' : 'is-on'}`} onClick={onToggle} />
    </div>
  );
  const serviceGroups = data.groups.filter((group) => group.kind === 'service');
  const bookmarkGroups = data.groups.filter((group) => group.kind === 'bookmark');
  const hiddenCount = (data.preferences.hiddenSpaces || []).length + data.groups.filter((group) => group.hidden).length;
  const countOf = (id: string) => data.links.filter((link) => link.groupId === id).length;
  return <div className="settings-page space-settings-page">
    <section className="settings-card">
      <h3>我的空间</h3>
      <p>决定侧栏里显示哪些板块。隐藏只是收起来，项目和分组都还在，随时可以重新显示。</p>
      <div className="space-list">
        {spaces.map((space) => row(space.id, space.name, space.hint, hidden.has(space.id), () => { toggleSpace(space.id); onToast(hidden.has(space.id) ? `已显示${space.name}` : `已隐藏${space.name}`); }))}
      </div>
    </section>
    <section className="settings-card">
      <h3>分组</h3>
      <p>暂时隐藏一个分组，它和里面的项目都不会出现在侧栏、启动台和搜索结果里。</p>
      {!serviceGroups.length && !bookmarkGroups.length && <small className="space-empty">还没有分组。</small>}
      {serviceGroups.length > 0 && <>
        <div className="space-group-label">服务与应用</div>
        <div className="space-list">{serviceGroups.map((group) => row(group.id, group.name, `${countOf(group.id)} 个项目`, !!group.hidden, () => { toggleGroup(group.id); onToast(group.hidden ? `已显示${group.name}` : `已隐藏${group.name}`); }, group.color))}</div>
      </>}
      {bookmarkGroups.length > 0 && <>
        <div className="space-group-label">网址收藏夹</div>
        <div className="space-list">{bookmarkGroups.map((group) => row(group.id, group.name, `${countOf(group.id)} 个项目`, !!group.hidden, () => { toggleGroup(group.id); onToast(group.hidden ? `已显示${group.name}` : `已隐藏${group.name}`); }, group.color))}</div>
      </>}
      {hiddenCount > 0 && <small className="space-summary">当前隐藏了 {hiddenCount} 项，它们不会出现在侧栏里。</small>}
    </section>
  </div>;
}

/** 网络：全局代理。 */
function NetworkSettings({ onToast }: { onToast: (text: string) => void }) {
  const [proxyUrl, setProxyUrl] = useState('');
  const [proxyBusy, setProxyBusy] = useState(false);
  useEffect(() => { getProxy().then((value) => setProxyUrl(value.url || '')).catch(() => {}); }, []);
  const persist = async (next: string, message: string) => {
    setProxyBusy(true);
    try { const saved = await saveProxy(next); setProxyUrl(saved.url); onToast(message); }
    catch (error) { onToast(error instanceof Error ? error.message : '代理保存失败'); }
    finally { setProxyBusy(false); }
  };
  return <div className="settings-page">
    <section className="settings-card">
      <h3>全局网络代理</h3>
      <p>每日影视、Gmail 这类需要出网的组件共用这一个代理。填一次即可，之后新增的组件自动复用；如果某个组件自己填了代理，以它自己的为准。</p>
      <label>代理地址<input value={proxyUrl} onChange={(event) => setProxyUrl(event.target.value)} placeholder="http://192.168.1.2:7890（留空表示直连）" spellCheck={false} /></label>
      <div className="settings-actions">
        <button className="button-primary" disabled={proxyBusy} onClick={() => void persist(proxyUrl.trim(), proxyUrl.trim() ? '代理已保存' : '已改为直连')}>{proxyBusy ? '保存中…' : '保存代理'}</button>
        {proxyUrl && <button className="button-secondary" disabled={proxyBusy} onClick={() => void persist('', '已改为直连')}>清空</button>}
      </div>
      <small>支持 http、https、socks5。留空则所有组件直连。</small>
    </section>
  </div>;
}

/** 备份与恢复：导出、导入、自动备份历史。 */
function BackupSettings({ data, onSave, onToast }: { data: AppData; onSave: (data: AppData) => void; onToast: (text: string) => void }) {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [restoring, setRestoring] = useState(false);
  useEffect(() => { getBackups().then(setBackups).catch(() => {}); }, []);
  // 缺省视为开启；只有显式 false 才是关闭。
  const autoBackup = data.preferences.autoBackup !== false;
  const toggleAutoBackup = () => {
    const next = !autoBackup;
    onSave({ ...data, preferences: { ...data.preferences, autoBackup: next ? undefined : false } });
    onToast(next ? '已开启自动备份' : '已关闭自动备份');
  };
  const restore = async (name: string) => {
    if (!window.confirm('恢复这个备份会替换当前配置，并先自动备份当前版本。继续吗？')) return;
    setRestoring(true);
    try {
      await restoreBackup(name);
      onToast('备份已恢复，正在重新加载…');
      setTimeout(() => window.location.reload(), 500);
    } catch (error) { onToast(error instanceof Error ? error.message : '恢复失败'); }
    finally { setRestoring(false); }
  };
  const backupTime = (value: string) => new Date(value).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return <div className="settings-page">
    <section className="settings-card">
      <h3>备份与恢复</h3>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <strong style={{ fontSize: 12, fontWeight: 500, color: 'var(--accent-strong)' }}>自动备份</strong>
          <small style={{ fontSize: 10, lineHeight: 1.7, color: 'var(--dialog-muted)' }}>开启后普通保存最多每 30 分钟生成一份快照，保留最近 5 份；关闭后普通保存不再备份，导入或恢复前仍会备份一次当前配置。</small>
        </div>
        <button type="button" role="switch" aria-checked={autoBackup} aria-label="自动备份" title={autoBackup ? '已开启自动备份' : '已关闭自动备份'} onClick={toggleAutoBackup} style={{ flexShrink: 0, width: 42, height: 24, padding: 0, borderRadius: 999, border: '1px solid var(--card-border)', background: autoBackup ? 'var(--accent)' : 'var(--card-border)', position: 'relative', cursor: 'pointer', transition: 'background .18s' }}>
          <span style={{ position: 'absolute', top: 2, left: autoBackup ? 20 : 2, width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.18)', transition: 'left .18s' }} />
        </button>
      </div>
      <p>项目、待办和组件布局都保存在 NAS。建议在大改动前导出一份。</p>
      <div className="settings-actions">
        <a className="button-secondary" href="/api/export" download><Download size={16} />导出全部配置</a>
        <label className="button-secondary import-button"><Upload size={16} />导入配置备份<input type="file" accept="application/json,.json" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; if (!window.confirm('导入会替换当前导航配置，并自动在 NAS 保留替换前的备份。继续吗？')) return; try { onSave(await importData(JSON.parse(await file.text()))); onToast('备份已恢复'); } catch (error) { onToast(error instanceof Error ? error.message : '导入失败'); } event.target.value = ''; }} /></label>
      </div>
      <small>普通保存最多每 30 分钟生成一份快照，保留最近 5 份，受上方「自动备份」开关控制；导入或恢复前始终会备份当前配置。</small>
      <div className="backup-history"><div className="backup-history-heading"><strong>最近备份</strong><small>最多 5 份 · 恢复前会再备份当前配置</small></div>{backups.length ? backups.map((backup) => <div className="backup-row" key={backup.name}><span><strong>{backupTime(backup.mtime)}</strong><small>{Math.max(1, Math.round(backup.size / 1024))} KB</small></span><button className="button-secondary" disabled={restoring} onClick={() => void restore(backup.name)}><RotateCcw size={13} />恢复</button></div>) : <small className="backup-empty">暂无自动备份</small>}</div>
    </section>
  </div>;
}

/** 运行日志：本次运行最近的错误与关键事件，复制后即可随反馈发出。 */
function LogSettings({ onToast }: { onToast: (text: string) => void }) {
  const [payload, setPayload] = useState<RuntimeLogPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (silent = false) => {
    if (!silent) setBusy(true);
    try { setPayload(await getRuntimeLogs(300)); }
    catch (error) { if (!silent) onToast(error instanceof Error ? error.message : '运行日志读取失败'); }
    finally { if (!silent) setBusy(false); }
  }, [onToast]);
  // The page is meant to be open while the user reproduces a problem, so poll
  // gently instead of asking them to hit refresh every time.
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(true); }, 8000);
    return () => window.clearInterval(timer);
  }, [load]);
  const entries = payload?.entries || [];
  const clear = async () => {
    if (!entries.length || !window.confirm('清空本次运行日志？清空后无法恢复。')) return;
    try {
      await clearRuntimeLogs();
      setPayload((current) => current ? { ...current, entries: [], total: 0 } : current);
      onToast('运行日志已清空');
    } catch (error) { onToast(error instanceof Error ? error.message : '运行日志清空失败'); }
  };
  const copy = async () => {
    const text = buildLogText(payload);
    try { await navigator.clipboard.writeText(text); onToast('日志已复制，发给开发者即可'); return; } catch { /* HTTP origins may not expose the clipboard API. */ }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      onToast(ok ? '日志已复制，发给开发者即可' : '复制失败，请手动选择日志');
    } catch { onToast('复制失败，请手动选择日志'); }
  };
  return <div className="settings-page runtime-log-page">
    <section className="settings-card runtime-log-card">
      <h3>运行日志</h3>
      <p>这里记录本次运行中的错误与关键事件。遇到问题时先打开这个页面复现一次，然后点「一键复制」把日志发过来，就能按时间线定位。</p>
      <div className="runtime-log-meta">
        <span>版本 <b>{payload?.meta.version ? `v${payload.meta.version}` : '读取中…'}</b></span>
        <span>已运行 <b>{payload ? runtimeDuration(payload.meta.uptimeSec) : '…'}</b></span>
        <span>条目 <b>{entries.length}</b>{payload && payload.total > entries.length ? `（共 ${payload.total} 条）` : ''}</span>
        <span>只保留本次运行，重启后清空</span>
      </div>
      <div className="runtime-log-actions">
        <button className="button-secondary" onClick={() => void load()} disabled={busy}><RefreshCw size={14} className={busy ? 'spin' : ''} />刷新</button>
        <button className="button-primary" onClick={() => void copy()} disabled={!entries.length}><Copy size={14} />一键复制</button>
        <button className="button-secondary" onClick={() => void clear()} disabled={!entries.length}><Trash2 size={14} />清空</button>
      </div>
      {!payload && <div className="runtime-log-empty">{busy ? '正在读取运行日志…' : '暂无日志。'}</div>}
      {payload && !entries.length && <div className="runtime-log-empty">本次运行还没有记录。发生错误、萌宠下载失败或代理异常时会显示在这里。</div>}
      {entries.length > 0 && <ol className="runtime-log-list">
        {entries.map((entry) => <li className={`runtime-log-entry is-${entry.level}`} key={entry.id}>
          <span className="runtime-log-time" title={new Date(entry.at).toLocaleString('zh-CN')}>{logClock(entry.at)}</span>
          <span className={`runtime-log-level is-${entry.level}`}>{entry.level === 'error' ? '错误' : entry.level === 'warn' ? '警告' : '信息'}</span>
          <div className="runtime-log-message">
            <span>{entry.message}</span>
            <small className="runtime-log-source">{entry.source}</small>
            {entry.detail && entry.detail !== entry.message && <details className="runtime-log-detail"><summary>详情</summary><pre>{entry.detail}</pre></details>}
          </div>
        </li>)}
      </ol>}
    </section>
  </div>;
}

function runtimeDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours) return `${hours} 小时 ${minutes} 分`;
  if (minutes) return `${minutes} 分 ${total % 60} 秒`;
  return `${total} 秒`;
}

function logClock(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString('zh-CN', { hour12: false });
}

function buildLogText(payload: RuntimeLogPayload | null): string {
  if (!payload) return 'Paletteboard 运行日志：暂无数据';
  const header = [
    `Paletteboard v${payload.meta.version} · ${payload.meta.node}`,
    `生成时间：${new Date().toLocaleString('zh-CN')}`,
    `本次运行：${runtimeDuration(payload.meta.uptimeSec)} · 共 ${payload.entries.length} 条（最新在前）`,
    '',
  ];
  const lines = payload.entries.map((entry) => {
    const when = new Date(entry.at).toLocaleString('zh-CN', { hour12: false });
    const detail = entry.detail && entry.detail !== entry.message ? `\n${entry.detail}` : '';
    return `[${when}] [${entry.level.toUpperCase()}] [${entry.source}] ${entry.message}${detail}`;
  });
  return [...header, ...lines].join('\n');
}

/** 账号与密码：登录账号、改密码、密码本密钥说明。 */
function AccountSettings({ onToast }: { onToast: (text: string) => void }) {
  return <div className="settings-page">
    <section className="settings-card">
      <h3>账号与密码</h3>
      <p>登录密码同时用于加密密码本。修改后所有会话失效，需要重新登录。</p>
      <PasswordPanel onToast={onToast} />
    </section>
  </div>;
}

/** 关于：品牌、版本、外链与许可。 */
function AboutSettings({ onToast }: { onToast: (text: string) => void }) {
  const [serverVersion, setServerVersion] = useState<string | null>(null);
  const [serverFailed, setServerFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch('/api/health')
      .then((response) => response.json())
      .then((result) => {
        if (!alive) return;
        if (typeof result?.version === 'string' && result.version) setServerVersion(result.version);
        else setServerFailed(true);
      })
      .catch(() => { if (alive) setServerFailed(true); });
    return () => { alive = false; };
  }, []);
  const version = `v${__APP_VERSION__}`;
  const copyVersion = async () => {
    try { await navigator.clipboard.writeText(version); onToast('版本号已复制'); return; } catch { /* HTTP origins may not expose the clipboard API. */ }
    try {
      const area = document.createElement('textarea');
      area.value = version;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      onToast(ok ? '版本号已复制' : '复制失败，请手动选择版本号');
    } catch { onToast('复制失败，请手动选择版本号'); }
  };
  return <div className="settings-page about-settings">
    <section className="settings-card about-brand-card">
      <div className="about-brand">
        <span className="eyebrow">SELF-HOSTED DASHBOARD</span>
        <h3>Paletteboard</h3>
        <strong>调色板</strong>
      </div>
      <p>一处抵达你的应用、媒体与日常。自托管的个人导航工作台，把服务、书签、小组件与日常收在同一块看板上。</p>
      <div className="about-version">
        <span>页面版本</span>
        <strong>{version}</strong>
        <button className="button-secondary about-copy" onClick={() => void copyVersion()} title="复制版本号"><Copy size={13} />复制</button>
      </div>
      <div className="about-version">
        <span>服务端版本</span>
        <strong>{serverVersion ? `v${serverVersion}` : serverFailed ? '暂时无法读取' : '读取中…'}</strong>
      </div>
      <small>页面与服务端版本不一致时，多半是浏览器缓存了旧页面，刷新一次即可。</small>
    </section>
    <section className="settings-card">
      <h3>项目</h3>
      <p>项目主页、更新记录与问题反馈都在 GitHub 上。</p>
      <div className="about-links">
        <a className="about-link" href="https://github.com/chekiye/paletteboard-community" target="_blank" rel="noreferrer"><Code size={15} /><span><strong>GitHub 仓库</strong><small>chekiye/paletteboard-community</small></span><ExternalLink size={13} /></a>
        <a className="about-link" href="https://github.com/chekiye/paletteboard-community/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer"><ScrollText size={15} /><span><strong>更新日志</strong><small>每个版本改了什么</small></span><ExternalLink size={13} /></a>
        <a className="about-link" href="https://github.com/chekiye/paletteboard-community/issues" target="_blank" rel="noreferrer"><MessageSquare size={15} /><span><strong>问题反馈</strong><small>报 bug 或提建议</small></span><ExternalLink size={13} /></a>
      </div>
      <small className="about-tip">反馈时请附上版本号 {version}，方便快速定位问题。</small>
    </section>
    <section className="settings-card">
      <h3>功能一览</h3>
      <div className="about-stats">
        <div><strong>29</strong><small>个组件</small></div>
        <div><strong>8</strong><small>套主题</small></div>
        <div><strong>7</strong><small>种尺寸</small></div>
      </div>
      <p className="about-note">服务、书签与日常小组件，都收在同一块看板上。</p>
      <a className="about-license" href="https://github.com/chekiye/paletteboard-community/blob/main/LICENSE" target="_blank" rel="noreferrer" title="查看许可原文"><Scale size={14} /><span>PolyForm Noncommercial 1.0.0</span><ExternalLink size={11} /></a>
    </section>
  </div>;
}
