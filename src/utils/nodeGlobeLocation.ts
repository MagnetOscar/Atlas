import { parseTags } from '@/utils/tagHelper'

const LOCATION_TAG = 'globe-location:'

export function getNodeGlobeLocation(tags: string | undefined): { coord: [number, number], city: string, hub: boolean } | null {
  const tag = parseTags(tags).find(item => item.text.toLowerCase().startsWith(LOCATION_TAG))
  if (!tag)
    return null
  const [latitude, longitude, city, role, extra] = tag.text.slice(LOCATION_TAG.length).split('|').map(value => value.trim())
  if (!latitude || !longitude || !city || city.length > 72 || extra !== undefined || (role !== undefined && role !== 'hub'))
    return null
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180)
    return null
  return { coord: [lat, lng], city, hub: role === 'hub' }
}
