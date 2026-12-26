import type { Lang, Msg, Text } from './i18n.ts'
import type { Location } from './location.ts'
import type { InvitedRole, Role } from './roles.ts'
import type { CostCategory, RequestKind } from './schemas.ts'

export interface User {
  id: string
  name: string
  email: string
  language: Lang
}

export interface HouseSummary {
  id: string
  name: string
  area: string
  city: string
  widthFt: number
  depthFt: number
  floors: number
  stageIndex: number
  stageProgress: number
  percent: number
  /** Whether the starting point of the build has been recorded. */
  startSet: boolean
  /** Null when not set, and always null for roles that may not see it. */
  budgetPaisa: number | null
  site: Location | null
  setupHidden: boolean
  role: Role
}

export interface ArchivedHouse {
  id: string
  name: string
  city: string
}

export interface Member {
  id: string
  name: string
  role: Role
  joinedAt: string
}

export interface House extends HouseSummary {
  members: Member[]
}

export interface Notification {
  id: string
  houseId: string | null
  title: string
  body: string | null
  /** The same words as templates, for showing them in the reader's language. */
  msg: { title: Msg; body: Text | null } | null
  link: string | null
  readAt: string | null
  createdAt: string
}

export interface NotificationList {
  items: Notification[]
  unread: number
}

/** Everything the server can push to an open app. */
export type LiveEvent =
  | { type: 'notification'; notification: Notification }
  | { type: 'notifications.read' }
  | { type: 'house.changed'; houseId: string }

export interface Task {
  id: string
  stage: string
  title: string
  done: boolean
  doneBy: string | null
  doneAt: string | null
  needsCheck: boolean
  /** The last inspection, if there has been one. */
  passed: boolean | null
  checkNote: string | null
  checkedBy: string | null
}
export interface Update {
  id: string
  author: string
  body: string
  workers: number | null
  finished: string[]
  /** When it was written, if it had to wait for a signal before it could be sent. */
  writtenAt: string | null
  photos: string[]
  createdAt: string
}
export interface Work {
  tasks: Task[]
  updates: Update[]
}

export type Decision = 'PENDING' | 'APPROVED' | 'DECLINED'
export interface Cost {
  id: string
  what: string
  category: CostCategory
  amountPaisa: number
  spentOn: string
  status: Decision
  addedBy: string
  photos: string[]
}
export interface Money {
  /** Null for people who may only see their own costs. */
  budgetPaisa: number | null
  approvedPaisa: number
  pendingPaisa: number
  byCategory: { category: CostCategory; paisa: number }[]
  costs: Cost[]
}

export type RequestStatus = 'OPEN' | 'APPROVED' | 'DECLINED' | 'DONE'
export interface RequestSummary {
  id: string
  kind: RequestKind
  title: string
  amountPaisa: number | null
  status: RequestStatus
  author: string
  mine: boolean
  replies: number
  createdAt: string
}
export interface RequestDetail extends RequestSummary {
  body: string
  photos: string[]
  decidedBy: string | null
  messages: { id: string; author: string; mine: boolean; body: string; createdAt: string }[]
}

/** Someone who wants to join, or has been asked to. */
export interface Join {
  id: string
  houseId: string
  houseName: string
  city: string
  person: string
  role: InvitedRole
  /** Who has to answer. */
  awaiting: 'OWNER' | 'PERSON'
  note: string | null
  createdAt: string
}
export interface InviteInfo {
  houseName: string
  city: string
  role: InvitedRole
  invitedBy: string
}
export interface InspectorProfile {
  city: string
  years: number
  feePaisa: number
  licence: string
  about: string
  listed: boolean
}
export interface Inspector extends Omit<InspectorProfile, 'listed'> {
  id: string
  name: string
}

export interface HomeFeed {
  waiting: { key: string; title: Text; detail: Msg; link: string }[]
  recent: { id: string; text: string; msg: Msg | null; createdAt: string }[]
}
