import { getDeploymentVersion } from '@/lib/deployment-version'

export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json(
    { version: getDeploymentVersion() },
    { headers: { 'Cache-Control': 'no-store, max-age=0, must-revalidate' } },
  )
}
