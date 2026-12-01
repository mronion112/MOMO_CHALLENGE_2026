// Nét vẽ riêng của TechIn Bank; không dùng thư viện hoặc SVG dạng chuỗi HTML.
const paths = {
 scan:'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 12h10', receive:'M12 3v13M7 11l5 5 5-5M4 21h16', bills:'M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8M8 12h6', loan:'M3 16l5-3 5 2h6l2 2-7 4-11-2M14 3v7M11 6h6', otp:'M5 4h14v16H5zM8 9h1M12 9h1M16 9h1M8 15h8', lock:'M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4', report:'M5 22V3l14 3-4 5-10-2M10 14v3M10 20h0', limits:'M4 20V9M12 20V4M20 20v-7M2 9h4M10 4h4M18 13h4',
 back:'M15 5l-7 7 7 7M8 12h13', copy:'M8 8h12v13H8zM16 8V3H3v13h5',
 eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
 transfer:'M5 17L19 3M9 3h10v10M4 21h16', topup:'M12 5v14M5 12h14',
 beneficiaries:'M8 9a4 4 0 1 0 8 0 4 4 0 0 0-8 0M3 22v-3a9 9 0 0 1 18 0v3',
 history:'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5', home:'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
 notifications:'M5 17h14l-2-4V9a5 5 0 0 0-10 0v4zM10 21h4', settings:'M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6',
 credit:'M7 3v14M3 13l4 4 4-4M14 7h7M17 4v6', debit:'M7 21V7M3 11l4-4 4 4M14 17h7',
 continue:'M5 12l5 5L20 6', step_up:'M12 3v12M7 8l5-5 5 5M5 21h14',
 verify:'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4M12 18v1', hold:'M8 5v14M16 5v14', block:'M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4'
};
export function icon(name) {
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'icon'}))svg.setAttribute(key,value);
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]||paths.verify);svg.append(path);return svg;
}
