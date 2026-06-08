import { useEffect, useRef, Suspense, lazy } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  MessageSquare,
  Mic,
  Video,
  Network,
  ArrowRightLeft,
  Brain,
  ChevronDown,
} from 'lucide-react'
import { PageBackground } from '../components/ui/PageBackground'
import Navbar from '../components/Navbar'

gsap.registerPlugin(ScrollTrigger)

const ParticleField = lazy(() => import('@/components/home/ParticleField'))
const ArchitectureScene = lazy(() => import('@/components/home/ArchitectureScene'))

/* ─────────── Hero Section ─────────── */
function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const eyebrowRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const subtitleRef = useRef<HTMLParagraphElement>(null)
  const ctaRef = useRef<HTMLDivElement>(null)
  const scrollIndicatorRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ delay: 0.4 })

      tl.fromTo(eyebrowRef.current,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      )
        .fromTo(titleRef.current,
          { y: 40, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.8, ease: 'cubic-bezier(0.87, 0, 0.13, 1)' },
          '-=0.3'
        )
        .fromTo(subtitleRef.current,
          { y: 30, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.7, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          '-=0.4'
        )
        .fromTo(ctaRef.current,
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          '-=0.3'
        )
        .fromTo(scrollIndicatorRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.5, ease: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)' },
          '-=0.1'
        )
    }, sectionRef)

    return () => ctx.revert()
  }, [])

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[100dvh] flex items-center justify-center overflow-hidden"
      style={{ background: '#050508' }}
    >
      {/* Particle Field */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
        <Suspense fallback={null}>
          <ParticleField />
        </Suspense>
      </div>

      {/* Content */}
      <div className="relative z-10 max-w-[900px] mx-auto px-6 text-center" style={{ paddingTop: '80px' }}>
        <div ref={eyebrowRef} className="eyebrow-label mb-6">
          Artificial Intelligence Contact Center
        </div>

        <h1
          ref={titleRef}
          className="hero-title-gradient font-display font-bold"
          style={{
            fontSize: 'clamp(40px, 8vw, 80px)',
            lineHeight: 0.95,
            letterSpacing: '-0.04em',
          }}
        >
          跨渠道多智能体协同
        </h1>

        <p
          ref={subtitleRef}
          className="font-body mx-auto mt-6"
          style={{
            color: '#8892A8',
            fontSize: '20px',
            lineHeight: 1.7,
            maxWidth: '600px',
          }}
        >
          全渠道覆盖，多Agent协同，让交互体验更流畅
        </p>

        <div ref={ctaRef} className="flex flex-col sm:flex-row items-center justify-center gap-4 mt-10">
          <Link to="/config" className="btn-primary">
            <span>立即体验</span>
          </Link>
          <a
            href="#architecture"
            className="btn-secondary"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('architecture')?.scrollIntoView({ behavior: 'smooth' })
            }}
          >
            查看架构
          </a>
        </div>
      </div>

      {/* Scroll Indicator */}
      <div
        ref={scrollIndicatorRef}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10"
      >
        <ChevronDown
          size={24}
          style={{ color: '#4A5068' }}
          className="animate-chevron-bounce"
        />
      </div>
    </section>
  )
}

/* ─────────── Architecture Section ─────────── */
function ArchitectureSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(headerRef.current,
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 80%',
            once: true,
          },
        }
      )

      gsap.fromTo(sceneRef.current,
        { scale: 0.85, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 1.2,
          ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 60%',
            once: true,
          },
        }
      )
    }, sectionRef)

    return () => ctx.revert()
  }, [])

  return (
    <section
      ref={sectionRef}
      id="architecture"
      className="relative"
      style={{ background: '#050508', padding: '96px 0' }}
    >
      <div className="max-w-[1280px] mx-auto px-6">
        <div ref={headerRef} className="text-center mb-12">
          <div className="eyebrow-label mb-4">PLATFORM ARCHITECTURE</div>
          <h2 className="section-headline">三层架构，构建智能联络中心</h2>
          <p
            className="font-body mx-auto mt-4"
            style={{ color: '#8892A8', fontSize: '16px', maxWidth: '560px', lineHeight: 1.7 }}
          >
            体验感知层统一入口，Agent Native层智能调度，基础架构层稳定支撑
          </p>
        </div>

        <div ref={sceneRef}>
          <Suspense fallback={
            <div className="flex items-center justify-center" style={{ height: '600px' }}>
              <div className="font-mono text-sm" style={{ color: '#4A5068' }}>加载3D架构图...</div>
            </div>
          }>
            <ArchitectureScene />
          </Suspense>
        </div>
      </div>
    </section>
  )
}

/* ─────────── Capabilities Section ─────────── */
const capabilities = [
  {
    icon: [MessageSquare, Mic, Video],
    title: '文本 · 语音 · 视频 全渠道',
    description: '统一会话上下文，seamless channel switching。文本咨询随时升级为语音通话，语音通话一键开启视频面对面。',
    color: '#38F8FF',
  },
  {
    icon: [Network],
    title: '多Agent并行调度',
    description: '智能任务分解，将复杂查询分配给多个专业Agent并行处理。售前咨询、售后支持、技术解答，各司其职，协同响应。',
    color: '#7B61FF',
  },
  {
    icon: [ArrowRightLeft],
    title: 'BYOA 任意Agent接入',
    description: 'Bring Your Own Agent — 支持FastGPT、扣子 Coze、阿里百炼、Dify等主流Agent平台，一次配置，全渠道调用',
    color: '#00E5A0',
  },
  {
    icon: [Brain],
    title: '实时智能引擎',
    description: '意图识别、情感分析、上下文理解，毫秒级响应。每一次交互都沉淀为可分析的智能数据。',
    color: '#FFB020',
  },
]

function CapabilitiesSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const cardsRef = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(headerRef.current,
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 80%',
            once: true,
          },
        }
      )

      cardsRef.current.forEach((card, i) => {
        if (!card) return
        gsap.fromTo(card,
          { y: 50, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            delay: i * 0.15,
            ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
            scrollTrigger: {
              trigger: sectionRef.current,
              start: 'top 60%',
              once: true,
            },
          }
        )
      })
    }, sectionRef)

    return () => ctx.revert()
  }, [])

  return (
    <section
      ref={sectionRef}
      style={{ background: '#0A0A12', padding: '96px 0' }}
    >
      <div className="max-w-[1280px] mx-auto px-6">
        <div ref={headerRef} className="text-center mb-16">
          <div className="eyebrow-label mb-4">CORE CAPABILITIES</div>
          <h2 className="section-headline">四大核心能力</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {capabilities.map((cap, i) => (
            <div
              key={cap.title}
              ref={(el) => { cardsRef.current[i] = el }}
              className="glass-card p-8"
            >
              {/* Icon Group */}
              <div className="flex items-center gap-2 mb-6">
                {cap.icon.map((Icon, j) => (
                  <div
                    key={j}
                    className="flex items-center justify-center rounded-full"
                    style={{
                      width: '48px',
                      height: '48px',
                      background: `${cap.color}15`,
                      border: `1px solid ${cap.color}30`,
                    }}
                  >
                    <Icon size={22} style={{ color: cap.color }} />
                  </div>
                ))}
              </div>

              <h3 className="card-title mb-3">{cap.title}</h3>
              <p
                className="font-body text-sm"
                style={{ color: '#8892A8', lineHeight: 1.6 }}
              >
                {cap.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ─────────── Home Page ─────────── */
export default function Home() {
  return (
    <div style={{ background: '#050508' }} className="relative">
      <PageBackground variant="home" />
      <Navbar />
      <div className="relative z-10">
        <HeroSection />
        <ArchitectureSection />
        <CapabilitiesSection />
        {/* <TechStackSection /> */}
        {/* <DemoPreviewSection /> */}
      </div>
    </div>
  );
}