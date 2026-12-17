import Navbar from '../components/Navbar.jsx'
import Footer from '../components/Footer.jsx'
import NeuralAuraBackground from '../components/NeuralAuraBackground.jsx'

export default function MainLayout({ children }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-navy-950">
      <NeuralAuraBackground active variant="hero"/>
      <div className="relative z-10">
        <Navbar/>
        <main>{children}</main>
        <Footer/>
      </div>
    </div>
  )
}
