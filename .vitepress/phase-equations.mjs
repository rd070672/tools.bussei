import MarkdownIt from 'markdown-it'
import mathjax from 'markdown-it-mathjax3'

// Render only authored expressions during the build. Keep TeX for copying
// conditions. Break long expressions at mathematical boundaries for phones.
const tex=String.raw
export const formulas={
 grains:tex`\begin{aligned}
 S&=\sum_i\eta_i^2,\quad h(v)=v^2(3-2v)\\
 f_0&=\frac{\gamma}{w}\left[\frac{(1-S)^2}{4}+\sum_{i<j}\eta_i^2\eta_j^2\right]\\
 &\quad+\frac{\gamma w}{2}\sum_i|\nabla\eta_i|^2
 \end{aligned}`,
 motion:tex`\frac{\partial\eta_i}{\partial t}=-L_i\frac{\delta F}{\delta\eta_i}`,
 circle:tex`R^2(t)\simeq R_0^2-2L\gamma w\,t`,
 stored:tex`f_{\rm s}=E\sum_{i\in\mathrm{old}}h(\eta_i)`,
 fraction:tex`X_{\rm rx}=\frac{\sum_{i\in\mathrm{new}}A_i}{A_{\rm total}}`,
 energy:tex`\begin{aligned}
 F&=\int\!\left[f(v)+\frac{\kappa}{2}|\nabla v|^2\right]dA+F_{\rm el}\\
 f(v)&=\frac{a}{2}v^2+\frac{b}{4}v^4+\frac{g}{6}v^6
 \end{aligned}`,
 conserved:tex`\begin{aligned}
 c&=0.5+0.35x,\quad \mu_x=\frac{\delta F}{\delta x}\\
 \mathbf{J}_x&=-M\nabla\mu_x,\quad \frac{\partial x}{\partial t}=M\nabla^2\mu_x
 \end{aligned}`,
 instability:tex`\omega(k)=-Mk^2\left[f''(\bar x)+\kappa k^2\right]`,
 diameter:tex`D_i=2\sqrt{\frac{A_i}{\pi}},\qquad \bar D=\frac{1}{N}\sum_{i=1}^N D_i`,
 relax:tex`\begin{aligned}
 \frac{\partial\eta}{\partial t}&=-L\frac{\delta F}{\delta\eta}\\
 f'(\eta)&=a\eta+b\eta^3+g\eta^5
 \end{aligned}`,
 variants:tex`\boldsymbol{\varepsilon}^{*}\propto\eta\begin{pmatrix}1&0\\0&-1\end{pmatrix}`,
 order:tex`\eta_{\rm eq}=\begin{cases}0 & a\geq 0\\\pm\sqrt{-a/b} & a<0\end{cases}`,
 crack:tex`\begin{aligned}
 f_{\rm el}&=G\frac{(1-d)^2+10^{-4}}{2}|\nabla u|^2\\
 f_{\rm frac}&=\frac{G_c}{C}\left[\frac{w(d)}{\ell}+\ell|\nabla d|^2\right]
 \end{aligned}`,
 at1:tex`\mathrm{AT1}:\quad w(d)=d,\quad C=\frac{8}{3}`,
 at2:tex`\mathrm{AT2}:\quad w(d)=d^2,\quad C=2`,
 damage:tex`\frac{\partial d}{\partial t}=\max\left(0,-\frac{\delta F}{\delta d}\right),\quad 0\le d\le 1`,
 dissolution:tex`\begin{aligned}
 h&=\phi^2(3-2\phi)\\
 c_{\rm eq}&=s+(1-s)h,\quad \mu=A(c-c_{\rm eq})\\
 f&=W\phi^2(1-\phi)^2+\Delta f\,h\\
 &\quad +\frac{A}{2}(c-c_{\rm eq})^2+\frac{\kappa}{2}|\nabla\phi|^2
 \end{aligned}`,
 thermoOxide:tex`\begin{aligned}
 \Delta G&=\Delta H^\circ-T\Delta S^\circ-mRT\ln(p_{\mathrm{O}_2}/p^\circ)\\
 \ln(p_{\rm eq}/p^\circ)&=(\Delta H^\circ-T\Delta S^\circ)/(mRT)\\
 f_{\rm chem}&=\tfrac{A}{2}(c-c_0)^2+\tfrac{\Delta G}{G_r}h\\
 \mathcal D&=G_r A\nu(c-c_0)-\Delta G\\
 \partial_t\phi/L&=\nabla\cdot(K\nabla\phi)-2W\phi(1-\phi)(1-2\phi)\\
 &\quad+[\mathcal D/G_r-B(R-1)^2 h]h'\\
 \partial_t C&=D\nabla^2 c,\quad C=c+\nu h
 \end{aligned}`,
 reactionHeat:tex`\partial_tT=a^*\nabla^2T-\frac{\Delta H^\circ}{C^*}\partial_t h-\lambda(T-T_0)`,
 mixture:tex`\begin{aligned}
 G &= RT[c\ln c+(1-c)\ln(1-c)]\\
 &\quad+c(1-c)[L_0+L_1(2c-1)]\\
 F&=\int[G/(1\,\mathrm{kJ/mol})+\tfrac{\kappa}{2}|\nabla x|^2]\,dA+F_{\rm el}
 \end{aligned}`,
 variableFlux:tex`c=0.5+0.35x,\qquad \partial_t x=\nabla\cdot[M(x)\nabla(\delta F/\delta x)]`,
 oxide:tex`\begin{aligned}
 C&=c+\nu h,\quad \mu=Ac\\
 f&=\tfrac{A}{2}c^2+A\nu c_e h+W\phi^2(1-\phi)^2\\
 &\quad+\tfrac12\nabla\phi\cdot K\nabla\phi+\tfrac B2(e^*)^2
 \end{aligned}`,
 oxideRate:tex`\begin{aligned}
 \partial_t C&=D\nabla^2c,\qquad F=\int f\,dA\\
 \partial_t\phi/L&=\nabla\cdot(K\nabla\phi)-2W\phi(1-\phi)(1-2\phi)\\
 &\quad+[A\nu(c-c_e)-B(R-1)^2h]h'
 \end{aligned}`,
 oxideTensor:tex`K=\kappa\begin{pmatrix}1+\alpha\cos2\theta&\alpha\sin2\theta\\\alpha\sin2\theta&1-\alpha\cos2\theta\end{pmatrix}`,
 oxideStrain:tex`R=\frac{V_{\rm oxide}}{V_{\rm metal\,consumed}},\quad e^*=(R-1)h,\quad P=B e^*`,
 transport:tex`\frac{\partial\phi}{\partial t}=-L\frac{\delta F}{\delta\phi},\qquad\frac{\partial c}{\partial t}=M\nabla^2\mu`,
 fixed:tex`F_{\rm el}=\frac{B}{2}\int q^2\,dA`,
 periodic:tex`\widehat{\frac{\delta F_{\rm el}}{\delta q}}=B\left(\frac{k_x^2-k_y^2}{k_x^2+k_y^2}\right)^2\hat q,\quad\mathbf{k}\ne 0`,
 grainStrain:tex`q=\sum_i(-1)^{i+1} h(\eta_i)`
}

// Share the reference equations and substitute only the extended term.
formulas.anisotropicGrains=formulas.grains.replace(
 tex`\frac{\gamma w}{2}\sum_i|\nabla\eta_i|^2`,
 tex`\frac12\sum_i[\kappa_x(\partial_x\eta_i)^2+\kappa_y(\partial_y\eta_i)^2]`)
formulas.appliedStress=formulas.energy.replace('f(v)+','f(v)-'+tex`\sigma v+`)
formulas.stressRelax=formulas.relax.replace("f'(","(f-"+tex`\sigma\eta`+")'(").replace(tex`g\eta^5`,tex`g\eta^5-\sigma`)
formulas.layeredCrack=formulas.crack.replace('G_c','G_c(x)')
formulas.electrochemical=formulas.dissolution.replace(tex`\Delta f\,h`,tex`\Delta f_e\,h`)

export function phaseEquations(){
 const md=new MarkdownIt().use(mathjax)
 return Object.fromEntries(Object.entries(formulas).map(([name,source])=>{
  const html=md.render('$$\n'+source+'\n$$').trim()
  if(!html.startsWith('<mjx-container')||/data-mjx-error|<merror\b/.test(html))
   throw Error('Invalid phase-field equation '+name)
  return [name,{html,source}]
 }))
}
