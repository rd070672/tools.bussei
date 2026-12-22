// Independent sites in the standard setting of each space group.
export const dioxides=[
  // Experimental values in Table I, https://doi.org/10.1103/PhysRevB.81.085119
  {name:'ZrO2',type:'単斜晶',sg:14,a:5.15,b:5.21,c:5.32,beta:99.23,
    sites:[['Zr',.275,.040,.208],['O',.070,.332,.345],['O',.450,.756,.479]],
    note:'単斜晶相。b 軸を主軸とし、β は a 軸と c 軸の間の角度です。'},
  // Atsushi Togo, NIMS MDR, mp-685097, CC BY 4.0. Reduced to three 4a sites.
  // https://mdr.nims.go.jp/datasets/2a7adb0e-fbb2-4c58-9a88-1a1208d84044
  {name:'HfO2',type:'斜方晶 Pca2₁',sg:29,a:5.204671,b:4.9983499,c:5.02072906,beta:90,
    sites:[['Hf',.03332090,.26787867,.24214181],
           ['O',.36790287,.07200158,.37975417],
           ['O',.73497850,.45937725,.49110401]],
    note:'斜方晶の極性相。極性軸は c 軸です。A. Togo, NIMS（mp-685097、CC BY 4.0）'}
]
