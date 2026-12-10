var e=[`north`,`east`,`south`,`west`],t={north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};function n(e,t,n){switch(n){case`north`:return`${e},${t}:north`;case`west`:return`${e},${t}:west`;case`south`:return`${e},${t+1}:north`;case`east`:return`${e+1},${t}:west`}}function r(e,t,n){return t>=0&&n>=0&&t<e.width&&n<e.height}function i(e,i,a,o){let[s,c]=t[o];return!r(e,i,a)||!r(e,i+s,a+c)?`wall`:e.edges[n(i,a,o)]?.kind??`wall`}function a(e){if(e.known)return o(e);let t=[],n=(e,n,r,i)=>{if(i===`open`)return;let a=i===`door`?`door`:`wall`;r===`north`?t.push({key:`${e},${n}:north`,kind:a,x0:e,y0:n,x1:e+1,y1:n,ew:!0}):t.push({key:`${e},${n}:west`,kind:a,x0:e,y0:n,x1:e,y1:n+1,ew:!1})};for(let t=0;t<=e.height;t++)for(let r=0;r<=e.width;r++){if(r<e.width){let a=t===0||t===e.height?`wall`:i(e,r,t,`north`);n(r,t,`north`,a)}if(t<e.height){let a=r===0||r===e.width?`wall`:i(e,r,t,`west`);n(r,t,`west`,a)}}return t}function o(e){let t=[];for(let[n,r]of Object.entries(e.edges)){if(r.kind===`open`)continue;let e=/^(-?\d+),(-?\d+):(north|west)$/.exec(n);if(!e)continue;let i=Number(e[1]),a=Number(e[2]),o=r.kind===`door`?`door`:`wall`;e[3]===`north`?t.push({key:n,kind:o,look:r.look,x0:i,y0:a,x1:i+1,y1:a,ew:!0}):t.push({key:n,kind:o,look:r.look,x0:i,y0:a,x1:i,y1:a+1,ew:!1})}return t}function s(e){let t=e.replace(/^\n+|\n+$/g,``).split(`
`),n=(t.length-1)/2,r=((t[0]??``).length-1)/2,i={},a,o=(e,n)=>t[e]?.[n]??`#`,s=e=>e===` `?`open`:e===`D`?`door`:`wall`;for(let e=0;e<n;e++)for(let t=0;t<r;t++){if(o(2*e+1,2*t+1)===`@`&&(a=[t,e]),e>0){let n=s(o(2*e,2*t+1));n!==`wall`&&(i[`${t},${e}:north`]=n===`door`?{kind:n,door:{}}:{kind:n,door:null})}if(t>0){let n=s(o(2*e+1,2*t));n!==`wall`&&(i[`${t},${e}:west`]=n===`door`?{kind:n,door:{}}:{kind:n,door:null})}}return{width:r,height:n,edges:i,entrance:a}}var c=`
###################
#@    #     D     #
# ### # ### # ### #
# #   #   # # #   #
# # ##### # # # ###
#   D     #   #   #
### # ### ##### # #
#   #   #       # #
# ##### # ### ### #
#       #   #     #
# ### ##### # ### #
#   #     # D #   #
### # ### # # # # #
#     #       #   #
###################
`;export{i as a,n as i,c as n,a as o,t as r,s,e as t};