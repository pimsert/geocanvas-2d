import type { Page } from '@playwright/test';

const TOOL_TO_GROUP: Record<string, string> = {
  select: 'select',
  point: 'points',
  point_on_object: 'points',
  intersect: 'points',
  midpoint: 'points',
  projection: 'points',
  line: 'lines',
  segment: 'lines',
  segment_given_length: 'lines',
  ray: 'lines',
  vector: 'lines',
  perpendicular: 'constructions',
  parallel: 'constructions',
  perpendicular_bisector: 'constructions',
  angle_bisector_internal: 'constructions',
  angle_bisector_external: 'constructions',
  circle_center_point: 'circles',
  circle_center_radius: 'circles',
  circle_three_points: 'circles',
  compass: 'circles',
  semicircle: 'circles',
  circular_arc: 'circles',
  circumcircular_arc: 'circles',
  circular_sector: 'circles',
  circumcircular_sector: 'circles',
  tangent: 'circles',
  triangle: 'polygons',
  polygon: 'polygons',
  regular_polygon: 'polygons',
  centroid: 'centers',
  circumcenter: 'centers',
  incenter: 'centers',
  orthocenter: 'centers',
  circumcircle: 'centers',
  incircle: 'centers',
  conic_five_points: 'conics',
  parabola_four_points: 'conics',
  general_conic: 'conics',
  parabola: 'conics',
  ellipse: 'conics',
  hyperbola: 'conics',
  polar_curve: 'graphs',
  implicit_curve: 'graphs',
  inequality_region: 'graphs',
  slider: 'graphs',
  translate: 'transform',
  reflect_line: 'transform',
  reflect_point: 'transform',
  rotate: 'transform',
  dilate: 'transform',
  angle: 'measure',
  angle_given_size: 'measure',
  distance: 'measure',
  area: 'measure',
  perimeter: 'measure',
  slope: 'measure',
  text: 'annotate',
  right_angle_marker: 'annotate',
  equal_length_marker: 'annotate',
  equal_angle_marker: 'annotate',
  parallel_marker: 'annotate',
};

/**
 * Selects a geometry tool from the categorized grouped toolbar (Phase A5.1D).
 * Clicks directly if already visible as the group's primary button, or opens its category dropdown.
 */
export async function selectTool(page: Page, toolId: string, useTap = false): Promise<void> {
  const direct = page.getByTestId(`tool-${toolId}`).first();
  if (await direct.isVisible().catch(() => false)) {
    if (useTap) await direct.tap();
    else await direct.click();
    return;
  }

  const groupId = TOOL_TO_GROUP[toolId];
  if (!groupId) {
    throw new Error(`Unknown toolId "${toolId}" in selectTool helper`);
  }

  const groupBtn = page.getByTestId(`tool-group-${groupId}`);
  if (useTap) await groupBtn.tap();
  else await groupBtn.click();

  const menuItem = page.getByTestId(`tool-menu-${groupId}`).getByTestId(`tool-${toolId}`);
  if (useTap) await menuItem.tap();
  else await menuItem.click();
}
