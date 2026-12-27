// Paths relative to public/demos unless absolute. Attribution in public/demos/credits.txt.
const assets: Record<string, {poster:string; video?:string; mid?:string; end?:string}> = {
  "1": {"poster":"1.webp","video":"1.mp4"},
  "2": {"poster":"2.webp","video":"2.mp4"},
  "3": {"poster":"3.webp","video":"3.mp4"},
  "4": {"poster":"4.webp","video":"4.mp4"},
  "5": {"poster":"5.webp","video":"5.mp4"},
  "6": {"poster":"6.webp","video":"6.mp4"},
  "7": {"poster":"7-start.webp","end":"7-end.webp"},
  "9": {"poster":"9.webp","video":"9.mp4"},
  "10": {"poster":"10.webp","video":"10.mp4"},
  "11": {"poster":"11.webp","video":"/videos/tricep-dips-video.mp4"},
  "12": {"poster":"12.webp","video":"/videos/hammer-curls-video.mp4"},
  "13": {"poster":"13.webp","video":"/videos/shoulder-press-video.mp4"},
  "14": {"poster":"14.webp","video":"/videos/lateral-raises-video.mp4"},
  "15": {"poster":"15.webp","video":"/videos/pike-pushups-video.mp4"},
  "16": {"poster":"16.webp","video":"/videos/plank-video.mp4"},
  "17": {"poster":"17.webp","video":"/videos/russian-twists-video.mp4"},
  "18": {"poster":"18.webp","video":"/videos/dead-bug-video.mp4"},
  "19": {"poster":"19-start.svg","end":"19-end.svg"},
  "20": {"poster":"20.webp","video":"20.mp4"},
  "21": {"poster":"21-start.svg","end":"21-end.svg"},
  "22": {"poster":"22-start.svg","end":"22-end.svg"},
  "23": {"poster":"23-start.webp","end":"23-end.webp"},
  "24": {"poster":"24-gym.webp","video":"24-gym.mp4"},
  "25": {"poster":"25.webp","video":"25.mp4"},
  "26": {"poster":"26.webp","video":"26.mp4"},
  "27": {"poster":"27.webp","video":"27.mp4"},
  "28": {"poster":"28-start.webp","end":"28-end.webp"},
  "29": {"poster":"29-start.webp","end":"29-end.webp"},
  "30": {"poster":"30.webp","video":"30.mp4"},
  "31": {"poster":"31-start.webp","end":"31-end.webp"},
  "32": {"poster":"32-start.svg","end":"32-end.svg"},
  "33": {"poster":"33-start.svg","end":"33-end.svg"},
  "34": {"poster":"34-start.svg","end":"34-end.svg"},
  "35": {"poster":"35.webp","video":"35.mp4"},
  "36": {"poster":"36-start.webp","end":"36-end.webp"},
  "37": {"poster":"37-start.svg","end":"37-end.svg"},
  "38": {"poster":"38-start.webp","end":"38-end.webp"},
  "39": {"poster":"39-start.webp","end":"39-end.webp"},
  "40": {"poster":"40-start.webp","end":"40-end.webp"},
  "41": {"poster":"41-start.svg","end":"41-end.svg"},
  "42": {"poster":"42-start.svg","end":"42-end.svg"},
  "43": {"poster":"43.webp","video":"43.mp4"},
  "44": {"poster":"44-start.webp","end":"44-end.webp"},
  "45": {"poster":"45.webp","video":"45.mp4"},
  "46": {"poster":"46-start.webp","mid":"46-mid.webp","end":"46-end.webp"},
  "47": {"poster":"47-start.svg","end":"47-end.svg"},
  "48": {"poster":"48-start.svg","end":"48-end.svg"},
  "49": {"poster":"49-start.webp","end":"49-end.webp"},
  "50": {"poster":"50-start.webp","end":"50-end.webp"},
  "51": {"poster":"51.webp","video":"51.mp4"},
  "52": {"poster":"52.webp","video":"52.mp4"},
  "53": {"poster":"53.webp","video":"53.mp4"},
  "54": {"poster":"54.webp","video":"54.mp4"},
  "55": {"poster":"55-start.webp","end":"55-end.webp"},
  "56": {"poster":"56.webp","video":"56.mp4"},
  "57": {"poster":"57-start.webp","end":"57-end.webp"},
  "58": {"poster":"58-start.webp","end":"58-end.webp"},
  "59": {"poster":"59.webp","video":"59.mp4"},
  "60": {"poster":"60.webp","video":"60.mp4"},
  "61": {"poster":"61-start.webp","end":"61-end.webp"},
  "62": {"poster":"62.webp","video":"/videos/deadlifts-video.webm"},
  "63": {"poster":"63.webp","video":"63.mp4"},
  "64": {"poster":"64.webp","video":"/videos/squats-video.webm"},
  "65": {"poster":"65.webp","video":"65.mp4"},
  "66": {"poster":"66.webp","video":"66.mp4"},
  "67": {"poster":"67.webp","video":"67.mp4"},
  "68": {"poster":"68.webp","video":"68.mp4"},
  "69": {"poster":"69-start.webp","end":"69-end.webp"},
  "70": {"poster":"70.webp","video":"70.mp4"},
  "71": {"poster":"71.webp","video":"71.mp4"},
  "72": {"poster":"72.webp","video":"72.mp4"},
  "73": {"poster":"73-start.webp","end":"73-end.webp"},
  "74": {"poster":"74.webp","video":"74.mp4"},
  "75": {"poster":"75-start.webp","end":"75-end.webp"},
  "76": {"poster":"76.webp","video":"76.mp4"},
  "77": {"poster":"77.webp","video":"77.mp4"},
  "78": {"poster":"78.webp","video":"78.mp4"},
  "79": {"poster":"79.webp","video":"79.mp4"},
  "80": {"poster":"80-start.webp","end":"80-end.webp"},
  "81": {"poster":"81-start.webp","end":"81-end.webp"},
  "82": {"poster":"82-start.webp","end":"82-end.webp"},
  "83": {"poster":"83-start.webp","end":"83-end.webp"},
  "84": {"poster":"84.webp","video":"84.mp4"},
  "85": {"poster":"85-start.webp","end":"85-end.webp"},
  "86": {"poster":"86-gym.webp","video":"86-gym.mp4"},
  "87": {"poster":"56.webp","video":"56.mp4"},
  "88": {"poster":"88.webp","video":"88.mp4"},
  "89": {"poster":"89-gym.webp","video":"89-gym.mp4"},
  "90": {"poster":"90.webp","video":"90.mp4"},
  "91": {"poster":"91-start.webp","end":"91-end.webp"},
  "92": {"poster":"92.webp","video":"/videos/leg-raises-video.webm"},
  "93": {"poster":"93-start.webp","end":"93-end.webp"},
  "94": {"poster":"94-start.webp","end":"94-end.webp"},
  "95": {"poster":"95-start.webp","end":"95-end.webp"},
  "96": {"poster":"96-hold.webp"},
  "97": {"poster":"97-start.webp","end":"97-end.webp"},
  "walk": {"poster":"walk.webp","video":"walk.mp4"},
  "extension": {"poster":"extension.webp","video":"extension.mp4"},
  "swing": {"poster":"swing-start.webp","end":"swing-end.webp"},
};

const url = (path:string) => path.startsWith("/") ? path : "/demos/" + path;
const extraDemos = new Set(["2", "10", "12", "13", "14", "26", "51", "56", "65", "74", "77", "84"]);

export function extraDemonstration(id: string) {
  if (extraDemos.has(id)) {
    return { poster: url(id + "-gym.webp"), video: url(id + "-gym.mp4") };
  }
}

export function demonstration(id:string) {
  if (!Object.prototype.hasOwnProperty.call(assets, id)) return {};
  const asset = assets[id];
  return {poster:url(asset.poster), video:asset.video && url(asset.video), mid:asset.mid && url(asset.mid), end:asset.end && url(asset.end)};
}


// Some legacy routines use IDs from an older catalog. Match by name instead.
const planVariants: Record<string, string> = {
  "Walking Dumbbell Lunges": "walk",
  "One-Arm Dumbbell Row": "5",
  "Overhead Dumbbell Tricep Extension": "extension",
  "Kettlebell Swing": "swing",
  "Barbell Bench Press": "2",
  "Cable Chest Fly": "20",
  "Tricep Pushdowns": "77",
  "Lat Pulldown": "6",
  "Seated Cable Row": "51",
  "Barbell Overhead Press (OHP)": "84",
  "Bodyweight Squats": "7",
};

export function planDemonstration(name: string, catalog: {name: string; id: string}[]) {
  const id = catalog.find(entry => entry.name === name)?.id ?? planVariants[name];
  return id ? demonstration(id) : {};
}
