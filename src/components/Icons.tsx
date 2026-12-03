import type { ReactNode, SVGProps } from 'react'

function Icon({ children, ...p }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
      {children}
    </svg>
  )
}

export const IconHome = () => <Icon><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></Icon>
export const IconList = () => <Icon><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></Icon>
export const IconJar = () => <Icon><path d="M8 3h8M9 3v3c-2.5 1-4 3-4 6v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7c0-3-1.5-5-4-6V3" /><path d="M12 11v6M9.5 13.5 12 11l2.5 2.5" /></Icon>
export const IconSettings = () => <Icon><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></Icon>
export const IconPlus = () => <Icon strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></Icon>
export const IconChevronLeft = () => <Icon><path d="m15 18-6-6 6-6" /></Icon>
export const IconChevronRight = () => <Icon><path d="m9 18 6-6-6-6" /></Icon>
export const IconClose = () => <Icon><path d="M18 6 6 18M6 6l12 12" /></Icon>
export const IconTrash = () => <Icon><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /></Icon>
export const IconDownload = () => <Icon><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></Icon>
export const IconUpload = () => <Icon><path d="M12 21V9m0 0 4 4m-4-4-4 4M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2" /></Icon>
export const IconShare = () => <Icon><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></Icon>
export const IconArrowDown = () => <Icon><path d="M12 5v14m0 0 6-6m-6 6-6-6" /></Icon>
export const IconArrowUp = () => <Icon><path d="M12 19V5m0 0 6 6m-6-6-6 6" /></Icon>
export const IconPhone = () => <Icon><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></Icon>
