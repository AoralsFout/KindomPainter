import type { TerrainConfig } from './terrain';

export const PROJECT_VERSION = 1 as const;

export type ProjectVersion = typeof PROJECT_VERSION;
export type EntityId = string;

export interface WorldDate {
    year: number;
}

export interface NormalizedPoint {
    u: number;
    v: number;
}

export interface Country {
    id: EntityId;
    /** 首次改名前的名称；旧项目省略时以 name 作为初始名称。 */
    initialName?: string;
    name: string;
    color: string;
    notes?: string;
    /** 归档只影响目录组织；领土、事件和历史回放继续保留。 */
    archived?: true;
}

export interface TerritoryCellRun {
    start: number;
    length: number;
}

export interface CompressedCellSet {
    encoding: 'rle-v1';
    runs: TerritoryCellRun[];
}

export interface TerritoryOverlayChange {
    type: 'territory-overlay';
    targetCountryId: EntityId;
    sourceComponentId: string;
    stroke: NormalizedPoint[];
    affectedCells: CompressedCellSet;
}

export interface CountryNameSetChange {
    type: 'country-name-set';
    countryId: EntityId;
    name: string;
}

export type FacilityKind = 'city' | 'capital' | 'ruin' | 'fortress';
export type FacilityIcon =
    | 'capital' | 'city' | 'village' | 'port' | 'camp' | 'inn'
    | 'fortress' | 'tower' | 'gate' | 'battlefield' | 'barracks' | 'beacon'
    | 'palace' | 'temple' | 'shrine' | 'academy' | 'monument' | 'tomb' | 'market'
    | 'mine' | 'quarry' | 'farm' | 'forest' | 'mountain' | 'cave' | 'ruin' | 'bridge';

export interface Facility {
    id: EntityId;
    /** 旧版设施类型，仅为 version 1 存档兼容保留；新设施不再写入。 */
    kind?: FacilityKind;
    name: string;
    position: NormalizedPoint;
    icon?: FacilityIcon;
    color?: string;
    size?: number;
    notes?: string;
}

export interface FacilityUpsertChange {
    type: 'facility-upsert';
    facility: Facility;
}

export interface FacilityRemoveChange {
    type: 'facility-remove';
    facilityId: EntityId;
}

export type PathKind = 'road' | 'trade-route' | 'sea-route' | 'river' | 'border-note';

export interface WorldPath {
    id: EntityId;
    kind: PathKind;
    name?: string;
    points: NormalizedPoint[];
    notes?: string;
}

export interface PathUpsertChange {
    type: 'path-upsert';
    path: WorldPath;
}

export interface PathRemoveChange {
    type: 'path-remove';
    pathId: EntityId;
}

export interface ArrowAnnotation {
    id: EntityId;
    kind: 'arrow';
    name?: string;
    points: NormalizedPoint[];
    notes?: string;
}

export type TextAnnotationPlacement = 'floating' | 'ground';

export interface TextAnnotation {
    id: EntityId;
    kind: 'text';
    text: string;
    position: NormalizedPoint;
    size?: number;
    /** 旧项目省略时仍按原有悬浮方式渲染。 */
    placement?: TextAnnotationPlacement;
    notes?: string;
}

export type WorldAnnotation = ArrowAnnotation | TextAnnotation;

export interface AnnotationUpsertChange {
    type: 'annotation-upsert';
    annotation: WorldAnnotation;
}

export interface AnnotationRemoveChange {
    type: 'annotation-remove';
    annotationId: EntityId;
}

export type WorldChange =
    | TerritoryOverlayChange
    | CountryNameSetChange
    | FacilityUpsertChange
    | FacilityRemoveChange
    | PathUpsertChange
    | PathRemoveChange
    | AnnotationUpsertChange
    | AnnotationRemoveChange;

export interface TimelineEvent {
    id: EntityId;
    at: WorldDate;
    order: number;
    title: string;
    description?: string;
    tags: string[];
    relatedCountryIds: EntityId[];
    changes: WorldChange[];
    /** 历史修订永远是新事件；被引用事件保持不可变。 */
    revision?: {
        ofEventId: EntityId;
        reason?: string;
    };
}

export interface BranchParent {
    branchId: EntityId;
    forkAt: WorldDate;
    /** 同年存在多个事件时，分支继承到该事件（含）为止；省略表示继承该年全部事件。 */
    forkAfterEventId?: EntityId;
}

export interface WorldBranch {
    id: EntityId;
    name: string;
    parent?: BranchParent;
    events: TimelineEvent[];
}

export interface WorldProject {
    version: ProjectVersion;
    id: EntityId;
    name: string;
    terrain: TerrainConfig;
    countries: Country[];
    branches: WorldBranch[];
    rootBranchId: EntityId;
}
