import type { Lang, Msg, Text } from './i18n.ts'
import type { Location } from './location.ts'
import type { Role } from './roles.ts'
import type { Doing, Trade, Skill } from './trades.ts'
import type { CostCategory, RequestKind } from './schemas.ts'

export interface User {
  id: string
  name: string
  email: string
  language: Lang
}

/** Signing in waits for the code that was emailed. The token stays with the browser that asked. */
export interface CodeSent {
  token: string
  email: string
}
export interface SignInOptions {
  google: boolean
  /** Whether codes and password links can be emailed. */
  email: boolean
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
  /** Added by a contractor who hasn't handed it to its owner yet. */
  forClient: boolean
  /** The owner chose to build without an inspector. */
  skipInspector: boolean
  /** The owner has no contractor and reports the work themselves. */
  selfRun: boolean
  role: Role
  /** This person's trade, if they are a contractor. */
  trade: Trade | null
  /** The work this person may report here. */
  trades: readonly Skill[]
}

export interface ArchivedHouse {
  id: string
  name: string
  city: string
}

export interface Member extends Doing {
  id: string
  name: string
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
  trade: Skill
  title: string
  done: boolean
  doneBy: string | null
  doneAt: string | null
  needsCheck: boolean
  /** The last inspection, if there has been one. */
  passed: boolean | null
  checkNote: string | null
  checkedBy: string | null
  /** Null for inspections from before this was recorded. */
  checkedAt: string | null
}
export interface Update {
  id: string
  /** Null for general news. */
  trade: Skill | null
  author: string
  body: string
  workers: number | null
  finished: string[]
  /** When it was written, if it had to wait for a signal before it could be sent. */
  writtenAt: string | null
  photos: string[]
  createdAt: string
  edited: boolean
  /** Whether this person can still correct or remove it. */
  changeable: boolean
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
  mine: boolean
  /** Why it was declined. */
  note: string | null
  photos: string[]
}
export interface Money {
  /** Null for people who may only see their own costs. */
  budgetPaisa: number | null
  approvedPaisa: number
  pendingPaisa: number
  byCategory: { category: CostCategory; paisa: number }[]
  /** Extra costs the owner agreed to that nobody has added yet. */
  extras: { id: string; title: string; amountPaisa: number; author: string }[]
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
  role: Role
  trade: Trade | null
  scopes: Skill[] | null
  /** Who has to answer. */
  awaiting: 'OWNER' | 'PERSON'
  note: string | null
  createdAt: string
}
export interface InviteInfo {
  houseName: string
  city: string
  role: Role
  trade: Trade | null
  scopes: Skill[] | null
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
