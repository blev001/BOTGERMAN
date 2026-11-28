import natureA from "../art/german-nature-a.webp";
import natureB from "../art/german-nature-b.webp";
import cityBerlinA from "../art/berlin-streets-a.webp";
import cityBerlinB from "../art/berlin-streets-b.webp";
import cityMunich from "../art/munich-streets.webp";
import cityMoscowA from "../art/moscow-landmarks.webp";
import cityMoscowB from "../art/moscow-neighbourhood.webp";
import prospectMira97 from "../art/prospekt-mira-97.webp";
import cityMatador from "../art/matador-altufyevo.webp";
export const travelArt = {
  "german-nature-a": [natureA, 1536, 1024, 3],
  "german-nature-b": [natureB, 1086, 1448, 2],
  "berlin-streets-a": [cityBerlinA, 1774, 887, 2],
  "berlin-streets-b": [cityBerlinB, 1774, 887, 2],
  "munich-streets": [cityMunich, 1536, 1024, 3],
  "moscow-landmarks": [cityMoscowA, 1199, 1312, 2],
  "moscow-neighbourhood": [cityMoscowB, 1774, 887, 2],
  "prospekt-mira-97": [prospectMira97, 1024, 1536, 1],
  "matador-altufyevo": [cityMatador, 1024, 1536, 1],
} as const;
