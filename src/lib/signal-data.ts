export interface SignalWaypoint {
  readonly position: { x: number; y: number; z: number };
  readonly fragment: string;
  readonly dangerLevel: number;
}

export interface SignalChapter {
  readonly name: string;
  readonly waypoints: ReadonlyArray<SignalWaypoint>;
}

export const SIGNAL_CHAPTERS: ReadonlyArray<SignalChapter> = [
  {
    name: "The Broadcast",
    waypoints: [
      {
        position: { x: 200, y: 0, z: 150 },
        fragment: "...frequency locked. Repeating: WE HAVE BEEN HERE BEFORE YOU. WE WILL BE HERE AFTER...",
        dangerLevel: 1,
      },
      {
        position: { x: -300, y: 50, z: 250 },
        fragment: "...signal origin non-local. Triangulation returns paradox — source appears to precede its own transmission...",
        dangerLevel: 1,
      },
      {
        position: { x: 150, y: -100, z: -350 },
        fragment: "...automated beacon. Age estimate: indeterminate. Carbon dating fails. The signal predates the elements it is encoded in...",
        dangerLevel: 2,
      },
      {
        position: { x: -400, y: 25, z: 200 },
        fragment: "...coordinates received for convergence point. Navigation systems accepting input we did not authorize...",
        dangerLevel: 2,
      },
      {
        position: { x: 350, y: -50, z: -200 },
        fragment: "...broadcast ends with a question we cannot parse. The feeling it was addressed to us specifically will not dissipate...",
        dangerLevel: 2,
      },
    ],
  },
  {
    name: "The Pattern",
    waypoints: [
      {
        position: { x: 800, y: 0, z: 600 },
        fragment: "...the pattern is not random. It matches neural oscillation maps. It knows how thought works...",
        dangerLevel: 2,
      },
      {
        position: { x: -900, y: 150, z: 700 },
        fragment: "...COMMS array registering responses before we transmit. The conversation has already happened...",
        dangerLevel: 3,
      },
      {
        position: { x: 500, y: -200, z: -1000 },
        fragment: "...instruments confirm: space is thinner here. Not vacuum — something has been subtracted from the fabric...",
        dangerLevel: 3,
      },
      {
        position: { x: -1200, y: 100, z: 400 },
        fragment: "...crew reports identical dreams. Topology of a place that does not correspond to known geometry...",
        dangerLevel: 3,
      },
      {
        position: { x: 700, y: -150, z: -800 },
        fragment: "...signal has adapted to our encryption. Not broken — adapted. As if it grew a compatible organ...",
        dangerLevel: 4,
      },
      {
        position: { x: -600, y: 200, z: 1500 },
        fragment: "...it predicted our last three course corrections. We changed heading randomly. It predicted that too...",
        dangerLevel: 4,
      },
    ],
  },
  {
    name: "The Threshold",
    waypoints: [
      {
        position: { x: 2000, y: 0, z: 1500 },
        fragment: "...the source is not a place. Coordinates resolve to a state of being. Our instruments lack the dimension to express it...",
        dangerLevel: 4,
      },
      {
        position: { x: -2500, y: 300, z: 2000 },
        fragment: "...coherence readings suggest our perception of self is being... sampled. Not observed — tasted...",
        dangerLevel: 4,
      },
      {
        position: { x: 1800, y: -400, z: -2500 },
        fragment: "...hull sensors detect attention. Not radiation. Not force. Attention. Something is looking at us with its entire mass...",
        dangerLevel: 5,
      },
      {
        position: { x: -3000, y: 200, z: 1800 },
        fragment: "...the entity is not blocking our path. It IS our path. Every route we have taken led here. Every route does...",
        dangerLevel: 5,
      },
      {
        position: { x: 3500, y: -300, z: -2000 },
        fragment: "...COMMS array producing output in a language no crew member speaks but all crew members understand...",
        dangerLevel: 5,
      },
      {
        position: { x: -2000, y: 500, z: 4000 },
        fragment: "...distance to source: 0. Distance from source: 0. We have been inside it since before we launched...",
        dangerLevel: 5,
      },
      {
        position: { x: 5000, y: 0, z: 0 },
        fragment: "...THE SIGNAL WAS NEVER EXTERNAL. WHAT YOU FOLLOWED WAS THE SOUND OF YOUR OWN UNRAVELING. WE ARE THE PATTERN. YOU ARE THE LOOM. WEAVE OR BE WOVEN...",
        dangerLevel: 5,
      },
    ],
  },
];
