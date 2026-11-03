'use client'

import { toast } from 'sonner'

export type NotificationType = 'success' | 'error' | 'warning' | 'info'
export type NotificationOptions = NonNullable<Parameters<typeof toast.success>[1]>

const withDefaultDuration = (options?: NotificationOptions): NotificationOptions => ({
  duration: 4000,
  ...options,
})

export const notify = {
  success: (message: string, options?: NotificationOptions) => toast.success(message, withDefaultDuration(options)),
  error: (message: string, options?: NotificationOptions) => toast.error(message, withDefaultDuration(options)),
  warning: (message: string, options?: NotificationOptions) => toast.warning(message, withDefaultDuration(options)),
  info: (message: string, options?: NotificationOptions) => toast.info(message, withDefaultDuration(options)),
}
