/** All the asking, reading and counting happens here, away from the page: it never stutters. */
import { Finder } from './finder'
import { Memory, Net, type Trace } from './net'
import { readPlaces, searchPlaces, type Source } from './sources'
import type { Place, Rank, Snapshot } from './types'

export type Ask =
  | { do: 'look'; place: Place; wanted: string }
  | { do: 'want'; wanted: string }
  | { do: 'break'; source: Source; off: boolean }
  | { do: 'places'; id: number; text: string }
  | { do: 'compare'; id: number; places: Place[]; wanted: string }
export type Tell =
  | { is: 'trace'; trace: Trace }
  | { is: 'snapshot'; snapshot: Snapshot }
  | { is: 'started'; search: number }
  | { is: 'places'; id: number; places: Place[] | null }
  | { is: 'compare'; id: number; ranks: Rank[] }

const tell = (t: Tell) => postMessage(t)
const store = new Memory()
const net = new Net(store, (trace) => tell({ is: 'trace', trace }))
const quiet = new Net(store, () => {}) // names of places and other cities are not shown among the sources
const finder = new Finder(net, (snapshot) => tell({ is: 'snapshot', snapshot }))
const others = new Finder(quiet, () => {})

onmessage = async ({ data }: MessageEvent<Ask>) => {
  switch (data.do) {
    case 'look':
      tell({ is: 'started', search: finder.look(data.place, data.wanted) })
      break
    case 'want':
      finder.want(data.wanted)
      break
    case 'break':
      if (data.off) net.off.add(data.source)
      else {
        net.off.delete(data.source)
        net.forgive(data.source)
      }
      await finder.ask(data.source)
      break
    case 'places':
      tell({ is: 'places', id: data.id, places: await quiet.get('places', searchPlaces(data.text), { ttl: 30 * 86400, keep: 90 * 86400, timeout: 6000 }).then(readPlaces, () => null) })
      break
    case 'compare':
      tell({ is: 'compare', id: data.id, ranks: await others.compare(data.places, data.wanted) })
  }
}
