import { permanentRedirect } from 'next/navigation'

export default function AdminRoute() {
  permanentRedirect('/admin-dashboard')
}
