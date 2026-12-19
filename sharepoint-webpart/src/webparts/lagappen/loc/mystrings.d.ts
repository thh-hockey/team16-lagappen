declare interface ILagappenWebPartStrings {
  PropertyPaneDescription: string;
  BasicGroupName: string;
  UrlFieldLabel: string;
  UrlFieldDescription: string;
  InvalidUrl: string;
  FrameTitle: string;
  HeightModeLabel: string;
  HeightModeFill: string;
  HeightModeFixed: string;
  HeightLabel: string;
  BottomMarginLabel: string;
}

declare module 'LagappenWebPartStrings' {
  const strings: ILagappenWebPartStrings;
  export = strings;
}
