import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

export type FileNode = {
  name: string
  path: string
  type: 'dir' | 'file'
  size: number | null
  children: FileNode[] | null
}

type TreeProps = { selected: string | null; onOpen: (path: string) => void }

export function FileTree({ root, ...props }: TreeProps & { root: FileNode }) {
  return (
    <div className="py-1">
      {(root.children ?? []).map(n => <TreeNode key={n.path} node={n} depth={0} {...props} />)}
    </div>
  )
}

/** Folds a run of single-child folders (com / acme / bank) into one row. */
function foldChain(node: FileNode): { label: string; end: FileNode } {
  let label = node.name
  let end = node
  while (end.children?.length === 1 && end.children[0].type === 'dir') {
    end = end.children[0]
    label += `/${end.name}`
  }
  return { label, end }
}

function TreeNode({ node, depth, selected, onOpen }: TreeProps & { node: FileNode; depth: number }) {
  const holdsSelected = node.type === 'dir' && !!selected?.startsWith(`${node.path}/`)
  const [open, setOpen] = useState(holdsSelected || (depth === 0 && node.name === 'sources'))
  // Opening a file from search or a panel reveals it here; the user can
  // still close the folder again afterwards.
  const [seen, setSeen] = useState(selected)
  if (seen !== selected) {
    setSeen(selected)
    if (holdsSelected) setOpen(true)
  }

  const isSelected = selected === node.path
  const row = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (isSelected) row.current?.scrollIntoView({ block: 'nearest' })
  }, [isSelected])

  const base = 'flex h-6 w-full items-center gap-1 pr-2 text-left text-[13px]'
  if (node.type === 'file') {
    return (
      <button
        ref={row}
        onClick={() => onOpen(node.path)}
        title={node.name}
        aria-current={isSelected || undefined}
        className={`${base} ${isSelected ? 'bg-zinc-800 text-zinc-50' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-100'}`}
        style={{ paddingLeft: depth * 12 + 26 }}
      >
        <span className="truncate">{node.name}</span>
      </button>
    )
  }

  const { label, end } = foldChain(node)
  const Chevron = open ? ChevronDown : ChevronRight
  return (
    <div>
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        title={label}
        className={`${base} text-zinc-300 hover:bg-zinc-800/50`}
        style={{ paddingLeft: depth * 12 + 8 }}
      >
        <Chevron size={14} className="shrink-0 text-zinc-500" aria-hidden />
        <span className="truncate">{label}</span>
      </button>
      {open && end.children?.map(c => (
        <TreeNode key={c.path} node={c} depth={depth + 1} selected={selected} onOpen={onOpen} />
      ))}
    </div>
  )
}
