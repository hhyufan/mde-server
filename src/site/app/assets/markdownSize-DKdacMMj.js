function e(e){if(e.length>2e5)return!0;if(e.length<32e3)return!1;let n=-1;for(let r=0;r<1e3;r+=1)if(n=e.indexOf("\n",n+1),n<0)return!1;return!0}export{e as s};
