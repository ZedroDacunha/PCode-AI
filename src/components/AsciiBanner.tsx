const banner = `##    ##  #####  ##   ## ####### ##      #####  ######   #####  ####### ########
##    ## ##   ## ##   ## ##      ##     ##   ## ##   ## ##   ## ##         ##
##    ## ##   ##  ## ##  ##      ##     ##      ##   ## ##   ## ##         ##
##    ## ##   ##   ###   ######  ##     ##      ######  ####### ######     ##
 ##  ##  ##   ##  ## ##  ##      ##     ##      ## ##   ##   ## ##         ##
 ##  ##  ##   ## ##   ## ##      ##     ##   ## ##  ##  ##   ## ##         ##
  ####    #####  ##   ## ####### ######  #####  ##   ## ##   ## ##         ##`

// Converte as sequências ASCII em pixels contíguos, sem depender do tamanho dos glifos do SO.
const rows = banner.split('\n')
const width = Math.max(...rows.map(row => row.length))
const pixels = rows.flatMap((row, y) => Array.from(row.matchAll(/#+/g), match =>
  `M${match.index} ${y * 1.48}h${match[0].length}v1.48H${match.index}z`,
)).join('')

export default function AsciiBanner() {
  return (
    <h1 className="ascii-banner" aria-label="VOXELCRAFT">
      <svg aria-hidden="true" viewBox={`0 0 ${width} 11.45`} shapeRendering="crispEdges">
        <desc>{banner}</desc>
        <defs>
          <linearGradient id="green-terminal" x2="0" y2="1">
            <stop stopColor="#8af6a7" />
            <stop offset="1" stopColor="#43d773" />
          </linearGradient>
          <pattern id="scanlines" patternUnits="userSpaceOnUse" width="1" height="0.42">
            <path d="M0 0h1v.115H0z" fill="#0a4828" opacity=".19" />
          </pattern>
        </defs>
        <path d={pixels} transform="translate(0 1)" fill="#147542" />
        <path d={pixels} fill="url(#green-terminal)" />
        <path d={pixels} fill="url(#scanlines)" />
      </svg>
    </h1>
  )
}
