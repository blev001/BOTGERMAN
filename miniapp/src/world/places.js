import {features} from "./features"
import {trip} from "./market-places"
import {studio} from "./studio"
import {buildings} from "./buildings"
import {landscape} from "./landscape"
import {monument} from "./monuments"
import {city} from "./city"
import {countryside} from "./countryside"

export function buildPlace(id,refresh){
  const scene=studio(id,refresh)
  const cityKit={...scene,...buildings(scene)}
  const kit={...cityKit,...landscape(cityKit)}
  kit.terrain()
  if(!trip(kit)&&!countryside(kit)&&!monument(kit)&&!city(kit))throw Error("Missing location "+id)
  features(kit)
  return kit.finish()
}
