import type { Role } from './roles.ts'

export interface User {
  id: string
  name: string
  email: string
}

export interface HouseSummary {
  id: string
  name: string
  area: string
  city: string
  widthFt: number
  depthFt: number
  floors: number
  selfManaged: boolean
  stageIndex: number
  stageProgress: number
  role: Role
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
