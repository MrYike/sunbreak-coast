# Third-party assets

The game uses selected CC0 models from these creators.

- Kenney, [Car Kit](https://kenney.nl/assets/car-kit)
- Kenney, [Watercraft Kit](https://kenney.nl/assets/watercraft-kit)
- Kenney, [City Kit (Commercial)](https://kenney.nl/assets/city-kit-commercial)
- Kenney, [City Kit (Suburban)](https://kenney.nl/assets/city-kit-suburban)
- Kenney, [City Kit (Roads)](https://kenney.nl/assets/city-kit-roads)
- Quaternius, [Palm Tree](https://poly.pizza/m/DsrrAYmucG)
- Quaternius, [Man](https://poly.pizza/m/HMnuH5geEG)

## Runtime and build tools

- [Howler](https://github.com/goldfire/howler.js) plays the original, synthesised surf audio.
- [Three.quarks](https://github.com/Alchemist0823/three.quarks) renders the shore-break spray.
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) accelerates ground and camera queries.
- The island GLB was compressed with [glTF Transform](https://github.com/donmccurdy/glTF-Transform) and [meshoptimizer](https://github.com/zeux/meshoptimizer). To rebuild it from the original export, run `npx @gltf-transform/cli@4.5.1 meshopt original-island.glb src/models/island.glb --level medium --quantize-position 16`.
