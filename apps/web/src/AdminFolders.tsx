import { Folder, FolderOpen, Images, LockKeyhole } from 'lucide-react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import type { useData } from './api';

export type FolderItem = {
  id: string;
  name: string;
  parent_id: string | null;
  count: number;
  size: number;
  effective_visibility: string;
  system: boolean;
};
export type FolderList = { items: FolderItem[]; trashTotal: number };
type Workspace = {
  folders: ReturnType<typeof useData<FolderList>>;
  username: string;
  createFolder: () => void;
};
export const useWorkspace = () => useOutletContext<Workspace>();

const colors = ['#4687f7', '#ee8b9b', '#8a7de3', '#25b49d', '#efa942'];
export const folderColor = (index: number) => colors[index % colors.length];

// Walk the same tree for the sidebar, destinations and parent picker.
export function folderRows(items: FolderItem[], exclude?: string) {
  const children = new Map<string | null, FolderItem[]>();
  for (const item of items) {
    const parent = item.parent_id ?? null;
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(item);
  }
  const rows: { folder: FolderItem; path: string; depth: number }[] = [];
  function visit(parent: string | null, path: string, depth: number) {
    for (const folder of children.get(parent) ?? []) {
      if (folder.id === exclude) continue;
      const label = path ? path + ' / ' + folder.name : folder.name;
      rows.push({ folder, path: label, depth });
      visit(folder.id, label, depth + 1);
    }
  }
  visit(null, '', 0);
  return rows;
}
export function FolderOptions({ folders, exclude }: { folders: FolderItem[]; exclude?: string }) {
  return (
    <>
      {folderRows(folders, exclude).map(({ folder, path }) => (
        <option key={folder.id} value={folder.id}>
          {path}
        </option>
      ))}
    </>
  );
}
export function FolderTree({
  items,
  current,
  close,
}: {
  items: FolderItem[];
  current?: string;
  close?: () => void;
}) {
  const navigate = useNavigate();
  const select = (id: string) => {
    navigate('/admin/folders' + (id ? '?folder=' + encodeURIComponent(id) : ''));
    close?.();
  };
  return (
    <>
      <button
        className={'tree-item ' + (current === '' ? 'active' : '')}
        onClick={() => select('')}
      >
        <Images size={17} />
        <span>所有图片</span>
      </button>
      {folderRows(items).map(({ folder: f, path, depth }, i) => {
        const Icon = current === f.id ? FolderOpen : Folder;
        return (
          <button
            key={f.id}
            title={path}
            className={'tree-item ' + (current === f.id ? 'active' : '')}
            style={{ paddingLeft: 12 + Math.min(depth, 3) * 12 }}
            onClick={() => select(f.id)}
          >
            <Icon size={17} color={folderColor(i)} fill={folderColor(i) + '25'} />
            <span>{f.name}</span>
            {f.effective_visibility === 'private' && <LockKeyhole size={12} />}
            <small>{f.count}</small>
          </button>
        );
      })}
    </>
  );
}
