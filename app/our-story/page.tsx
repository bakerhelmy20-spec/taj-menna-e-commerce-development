import Link from 'next/link'

const materials = [
  ['Crepe', 'Fluid structure with a graceful drape for everyday elegance.'],
  ['Chiffon', 'Light, airy layers that move beautifully and feel effortless.'],
  ['Satin', 'A softly luminous finish for considered occasion dressing.'],
]

export default function OurStoryPage() {
  return (
    <main className="story-page">
      <header className="story-header"><Link className="story-logo" href="/">Taj Menna</Link><Link className="story-back" href="/">Back to shop</Link></header>
      <section className="story-hero">
        <span className="eyebrow">THE TAJ MENNA STORY</span>
        <h1>Our Story <em>— Taj Menna</em></h1>
        <p>Modest fashion, thoughtfully made. Pieces that let you feel beautifully yourself, through every season and every moment.</p>
      </section>
      <section className="story-intro">
        <div className="story-image story-image-large"><img src="/taj-menna-hero.png" alt="Taj Menna modest fashion collection" /></div>
        <div className="story-copy"><span className="eyebrow">A quiet point of view</span><h2>Designed for the way you live.</h2><p>Taj Menna began with a simple belief: modesty and modern style belong together. We create refined silhouettes with a gentle confidence—clothes that feel as considered as they look.</p><p>From the first sketch to the final stitch, each detail is chosen to make getting dressed feel calm, comfortable, and entirely your own.</p></div>
      </section>
      <section className="story-materials"><div className="story-section-heading"><span className="eyebrow">The vision & craft</span><h2>Beautiful materials.<br />Beautifully made.</h2></div><div className="material-grid">{materials.map(([name, text]) => <article className="material-card" key={name}><span>0{materials.findIndex(([item]) => item === name) + 1}</span><h3>{name}</h3><p>{text}</p></article>)}</div></section>
      <section className="story-essence"><div className="story-image"><img src="/taj-menna-hero.png" alt="Soft neutral textures from Taj Menna" /></div><div className="story-copy"><span className="eyebrow">Brand essence</span><h2>Elegance, with confidence.</h2><p>Taj Menna celebrates the beauty of a woman who knows herself. Our world is soft but never timid, timeless but never still—a space for modest beauty, personal expression, and everyday confidence.</p><Link className="story-link" href="/#collection">Explore the collection →</Link></div></section>
      <section className="story-closing"><p>“Wear what feels like you.”</p><span>— Taj Menna</span></section>
    </main>
  )
}
