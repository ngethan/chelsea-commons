// Finds faces with Apple's on-device Vision, whole and in close tiles so small ones count.
// Usage: swift scripts/squeeze-faces.swift image... prints {"path": [[x, y, width, height]]} in pixels.
import AppKit
import Vision

var found: [String: [[Int]]] = [:]
for path in CommandLine.arguments.dropFirst() {
	guard let image = NSImage(contentsOfFile: path)?
		.cgImage(forProposedRect: nil, context: nil, hints: nil)
	else { fatalError("cannot read \(path)") }
	var faces: [CGRect] = []
	for side in [max(image.width, image.height), 620, 380] {
		let step = side / 2
		for top in stride(from: 0, to: max(1, image.height - step), by: step) {
			for left in stride(from: 0, to: max(1, image.width - step), by: step) {
				let tile = CGRect(x: left, y: top, width: side, height: side)
					.intersection(CGRect(x: 0, y: 0, width: image.width, height: image.height))
				guard let crop = image.cropping(to: tile) else { continue }
				let request = VNDetectFaceRectanglesRequest()
				try VNImageRequestHandler(cgImage: crop).perform([request])
				for face in request.results ?? [] where face.confidence > 0.5 {
					let box = face.boundingBox
					let rect = CGRect(
						x: tile.minX + box.minX * tile.width, y: tile.minY + (1 - box.maxY) * tile.height,
						width: box.width * tile.width, height: box.height * tile.height)
					let known = faces.contains {
						let both = $0.intersection(rect)
						return both.width * both.height > 0.3 * min($0.width * $0.height, rect.width * rect.height)
					}
					if !known { faces.append(rect) }
				}
			}
		}
	}
	found[path] = faces.map { [Int($0.minX), Int($0.minY), Int($0.width), Int($0.height)] }
}
print(String(data: try JSONSerialization.data(withJSONObject: found), encoding: .utf8)!)
