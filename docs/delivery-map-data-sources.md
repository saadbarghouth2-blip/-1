# Delivery city map data

The map selects a store city. Administrative polygons are explanatory geography,
not delivery eligibility boundaries. Product availability and delivery charges
continue to use the store's existing city rules; no database migration is needed.

## Administrative boundaries

`src/data/deliveryCityBoundaries.json` contains six independently attributed
features. Coordinates use longitude/latitude (EPSG:4326).

- Riyadh, Al-Ahsa, Jeddah, Makkah and Madinah: selected from the simplified
  [geoBoundaries SAU ADM2 dataset](https://www.geoboundaries.org/api/current/gbOpen/SAU/ADM2/),
  boundary ID `SAU-ADM2-3984122`, boundary year 2021. Source: geoBoundaries /
  OpenStreetMap. These geometries retain the dataset's declared
  [CC BY-SA 2.0 license](https://creativecommons.org/licenses/by-sa/2.0/).
- Dammam: [OpenStreetMap relation 12399708](https://www.openstreetmap.org/relation/12399708),
  retrieved through the public Nominatim lookup API because the selected
  geoBoundaries release omits this governorate. Copyright OpenStreetMap
  contributors; [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  This feature retains its own license and provenance in its properties.

Only features were selected and display properties added. The source geometry
coordinates were retained. Preserve attribution and each feature's license when
redistributing the data. This data is not an official or real-time boundary feed.

The national outline used by the offline diagram comes from
[Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/),
`ne_110m_admin_0_countries`, public domain.

## Basemap and privacy

The interactive map uses Leaflet 1.9.4 and the Esri World Topographic Map public
tile service. Its attribution links to the service's full source credits. City
markers use approximate public city-center coordinates. Browser geolocation is
resolved locally to a city; precise customer coordinates are not sent to this
map or persisted by the city selector.

The map and boundary data load when the section approaches the viewport. A local
diagram and city buttons remain available if external map resources fail.
