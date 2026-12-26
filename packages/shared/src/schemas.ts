import { z } from 'zod'

// Zod normally compiles checks with eval, which the site's security policy forbids.
z.config({ jitless: true })

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'))

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(200),
})
export type RegisterInput = z.input<typeof registerSchema>

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) })
export type LoginInput = z.input<typeof loginSchema>
