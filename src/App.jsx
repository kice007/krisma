import { useEffect } from 'react'
import { MotionConfig } from 'framer-motion'
import Nav from './components/Nav'
import Hero from './sections/Hero'
import Presentation from './sections/Presentation'
import Film from './sections/Film'
import Parcours from './sections/Parcours'
import Bento from './sections/Bento'
import PartnersCard from './sections/PartnersCard'
import Advantages from './sections/Advantages'
import PhotoBand from './sections/PhotoBand'
import Faq from './sections/Faq'
import Waitlist from './sections/Waitlist'
import Footer from './sections/Footer'

export default function App() {
  // Arrivée depuis une autre page sur « /#faq » : défile jusqu'à la section.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!id) return
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 120)
    return () => clearTimeout(t)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full overflow-x-clip bg-white">
        <Nav />
        <main>
          <Hero />
          <Presentation />
          <Film />
          <Parcours />
          <Bento />
          <PartnersCard />
          <Advantages />
          <PhotoBand />
          <Faq />
          <Waitlist />
        </main>
        <Footer />
      </div>
    </MotionConfig>
  )
}
