#!/bin/sh
# Repaints our own daytime paintings as night ones, with an image model. The
# results differ each time, so look at them before cutting them out. Run from the
# top of the repo: paint.sh city | layers | river. See src/rebrand/mock/README.md.
set -e
# Any command that takes: "<prompt>" -o <out> -i <in> --aspect <ratio> --size 2K
paint="${PAINT:?Set PAINT to an image editing command}"
D=.context/dark-mode

P='Repaint this same painting of old New York as a warm, lively Friday night in the city, on dark paper. Keep the exact same composition, every building, window, rooftop, position and scale, the same loose gouache brushwork, and the same ragged brushed bottom edge. Replace all of the white paper, the whole sky above and the bare paper below the brushed edge, with one completely flat uniform near-black color, hex #161616, with no gradient, no stars, no glow and no texture in it. The buildings must stand out clearly from that near-black sky: light the walls with warm city light, so brick is rich red-brown and terracotta, limestone is warm honey and tan, and the far towers are soft mid slate blue with many tiny lights. Most windows are lit, in warm tungsten yellow, amber and a few soft white, irregular and inviting, so it feels like people are home, at dinner and out with friends. The streets glow warm gold with shopfronts, restaurant awnings, a few strings of cafe lights on rooftops, and tiny red and amber car lights. One or two small red neon signs without readable letters. The top of the Empire State Building is lit bright warm white. Shadows are soft and warm, never spooky: no green light, no heavy blue cast, no fog. Festive, welcoming, high contrast, rich color like Kodak slide film. No text, no visible people, no added buildings, no moon.'
C='Keep the exact same composition, every object, edge, position and scale, and the same gouache brushwork. The flat near-black areas, hex #161616, stay completely flat uniform #161616: no gradient, no stars, no glow, no texture, no moon.'
F="Repaint this same painting as a warm, lively Friday night. $C All of the white mist and white haze in the middle and on the hillside becomes flat near-black #161616 too, with only a few small far rooftops showing soft lit windows in it. No fog and no mist anywhere. Most windows of the brownstones and the hillside houses are lit in warm tungsten yellow and amber, inviting, as if people are home and having friends over. Brick is rich red-brown, trees are deep natural dark olive, lit warmly near the houses. The string lights over the rooftop table are all switched on, glowing warm gold, lighting the white tablecloth, the chairs, the plants and the roof, with a few small candles on the table: the dinner is about to start. The greenhouse skylight glows warm from inside. Shadows are soft and warm, never spooky: no green light, no heavy blue cast. Rich color like Kodak slide film. No people, no text, nothing added."
B="Repaint this same painting of the Brooklyn Bridge at night. $C The stone towers are lit from below in warm honey light, clearly visible, with soft warm shadows. A string of small warm white lights follows each main cable, and the roadway has a row of small golden lamps. The cables stay thin and in place. No fog, no water, no people, no text, nothing added."
R='Edit this painting. Change only the empty near-black space below the bridge and between the buildings: the bridge towers must stand in water, on solid stone feet. Paint the East River there at night: calm deep blue-black water, brushed in loose horizontal gouache strokes, with warm gold broken reflections of the bridge lights and towers, and a thin low far shoreline of tiny warm-lit buildings along the horizon just behind the bridge deck. The far shoreline ends in a clean painted edge against the sky. Everything above the shoreline stays completely flat uniform near-black #161616: no gradient, no glow, no stars, no fog, no mist, no moon. Keep the bridge, every building, tree, the rooftop table, the string lights, all positions, colors and scale exactly the same. Lively and warm, not spooky. No boats, no people, no text.'

case "$1" in
city)
	$paint "$P Keep the brightness of the walls fairly high, like early evening with every light on." -o $D/city.jpg -i $D/city-in.png --aspect 21:9 --size 2K
	;;
layers)
	$paint "$F" -o $D/wide-front.jpg -i $D/wide-front-in.png --aspect 16:9 --size 2K
	$paint "$B" -o $D/wide-bridge.jpg -i $D/wide-bridge-in.png --aspect 21:9 --size 2K
	$paint "$F" -o $D/tall-front.jpg -i $D/tall-front-in.png --aspect 4:3 --size 2K
	;;
river)
	$paint "$R" -o $D/wide-river.jpg -i $D/wide-river-in.png --aspect 16:9 --size 2K
	$paint "$R" -o $D/tall-river.jpg -i $D/tall-river-in.png --aspect 4:3 --size 2K
	;;
*)
	echo "usage: paint.sh city | layers | river" >&2
	exit 1
	;;
esac
