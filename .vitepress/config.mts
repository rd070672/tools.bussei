import { withEnglish } from './theme/english/build.mjs'
import { analyticsScript } from './theme/analytics.mjs'
import {execFileSync} from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vitepress'
import { mathRendering } from './math-cache.mjs'
import { phaseEquations } from './phase-equations.mjs'
import { toolCitations } from './tool-citations.mjs'
import { fields, methods, multiscale, views, overview, coupled } from './theme/tools/menu.mjs'

const navLink = ({ text, link }: { text: string, link: string }) => ({ text, link })
const navGroups = (groups: typeof fields | typeof methods) =>
  groups.map(({ text, items }) => ({ text, items: items.map(navLink) }))

const siteName = 'Tools | Bussei.jp'
const siteOrigin = 'https://tools.bussei.jp'
const math = mathRendering()
// Copy the actual displayed formulas from the versioned tool instructions.
const equations = Object.fromEntries(readdirSync('src').filter(f=>/^tool-.*\.md$/.test(f)).map(file=>{
  const md=readFileSync('src/'+file,'utf8')
  const expressions=[...md.matchAll(/\$\$([\s\S]*?)\$\$/g)].map(m=>m[1].trim())
  if(!expressions.length)for(const [,expression] of md.matchAll(/\$([^$\n]+=[^$\n]+)\$/g)){
    if(expression.length>6&&expressions.length<4)expressions.push(expression)
  }
  return [file.slice(5,-3),expressions]
}))
const cover = existsSync(new URL('../src/public/images/home-diffraction.webp', import.meta.url))
  ? '/images/home-diffraction.webp' : '/images/crystal.jpg'
export default defineConfig(withEnglish({

  base: '/',
  vite:{define:{__PHASE_EQUATIONS__:JSON.stringify(phaseEquations()),__TOOLS_EQUATIONS__:JSON.stringify(equations),__TOOLS_VERSION__:JSON.stringify(process.env.GITHUB_SHA?.slice(0,10)||execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim())}},
  lang: 'ja-JP',
  lastUpdated: true,
  sitemap: {
    hostname: siteOrigin,
    transformItems: items => items.filter(item => !/^\/?(?:tools\/(?:index)?|tool-index|(?:tools\/|tool-)(?:layered|feff-guide))(?:\.html|\/)?$/.test(item.url))
  },
  srcDir: 'src',
  // VitePress clears the build directory. Keep local checks separate from Pages.
  outDir: ['check:build', 'check:preview'].includes(process.env.npm_lifecycle_event ?? '')
    ? '.cache/preview' : undefined,
  // 小分類を移動しても記事 ID と公開 URL は「分野/ファイル名」のままにする。
  rewrites: path => path.replace(/^tool-/, 'tools/'),
  buildConcurrency: 8,
  title: siteName,
  description: '物性計算、単位換算、データ検索と結晶構造の可視化をブラウザで行えます。',
  cleanUrls: true,
  ...math,
  markdown: { ...math.markdown, config(md) {
    math.markdown.config?.(md)
    toolCitations(md)
  } },
  transformPageData({relativePath, frontmatter}) {
    const path = '/' + relativePath.replace(/^tool-/, 'tools/').replace(/\.md$/, '')
    const field = fields.find(g => g.items.some(item => item.link === path))
    const parents = []
    if (field) parents.push({ text: field.text, link: '/#' + field.id })
    if (multiscale.items.some(item => item.link === path)) {
      parents.push({ text: multiscale.text, link: '/#multiscale' })
    }
    if (parents.length) frontmatter.parents = parents
  },
  transformHead({ page, pageData }) {
    if (page === '404.md') return []
    const path = page === 'index.md' ? '/' : '/' + page.replace(/\/index\.md$/, '/').replace(/\.md$/, '')
    // The legacy /tools/ listing and the homepage use the same catalog.
    const url = new URL(path === '/tools/' ? '/' : path, siteOrigin).href
    return [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: pageData.title || 'Tools | Bussei.jp' }],
      ['meta', { property: 'og:description', content: pageData.description || pageData.title || '物性物理と材料科学' }]
    ]
  },

  head: [
    ['link',{rel:'manifest',href:'/manifest.webmanifest'}],
    ['meta',{name:'theme-color',content:'#7c3aed'}],
    ['script', {}, analyticsScript(siteOrigin)],
    ['style', {}, ':root{--cover:url("' + cover + '")}'],
    ['meta', { property: 'og:type', content: 'website' }],
    ["link", { rel: "icon", type: "image/svg+xml", href: "/bussei.svg" }],

    ["meta", { property: "og:image", content: siteOrigin + cover }],
    ["meta", { property: "og:site_name", content: siteName }],
  ],

  // https://vitepress.dev/reference/default-theme-config
  themeConfig: {
    siteTitle: 'Tools',
    search: {
      provider: 'local',
      options: {
        locales: {
          root: {
            translations: {
              button: { buttonText: 'ツールを検索', buttonAriaLabel: 'ツールを検索' },
              modal: {
                noResultsText: '該当するツールがありません',
                resetButtonTitle: '検索語を消去',
                footer: { selectText: '選択', navigateText: '移動', closeText: '閉じる' }
              }
            }
          }
        }
      }
    },
    returnToTopLabel: 'ページ上部へ',
    sidebarMenuLabel: views[0].text,
    outline: { label: 'このページの目次' },
    docFooter: { prev: '前のツール', next: '次のツール' },

    nav: [
      { text: 'ホーム', link: '/' },
      { text: views[0].text, items: [{ text: 'すべての分野', link: '/#catalog' }, ...navGroups(fields)] },
      { text: views[1].text, items: [{ text: '計算手法の一覧', link: '/#simulations' }, ...navGroups(methods)] },
      { text: multiscale.text, items: [overview, ...coupled].map(navLink) },
      { text: 'その他', items: [
        { text: 'このサイトについて', link: '/about' },
        { text: '用語集', link: 'https://bussei.jp/glossary' },
        { text: 'プライバシーポリシー', link: '/privacy' },
        { text: 'お問い合わせ', link: 'https://bussei.jp/contact' },
        { text: 'LLM のよくある質問', link: 'https://llm.bussei.jp/faq/' }
      ] }
    ],
    busseiLinks: [
      { icon: 'x', link: 'https://x.com/antimeron' },
      { icon: 'github', link: 'https://github.com/rd070672/tools.bussei' }
    ],
  },

}))
