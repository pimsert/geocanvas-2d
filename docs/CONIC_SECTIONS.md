# Conic Sections (`src/geometry/constructions/functionsAndConics.ts`)

All three conic sections are defined geometrically from parent objects and verified against their exact locus invariants:

1. **Parabola (`conic_parabola`)**: Defined by focus $F$ and directrix line $l$.
   - Focus lying on the directrix is classified as `degenerate`.
   - Every sampled point $P$ satisfies $d(P, F) = d(P, l)$.
2. **Ellipse (`conic_ellipse`)**: Defined by foci $F_1, F_2$ and a point $P$ on the ellipse (or `semiMajorExpr` $a$).
   - Requires $2a > |F_1 F_2|$; collinear/degenerate inputs are classified as `degenerate`.
   - Every sampled point $Q$ satisfies $|QF_1| + |QF_2| = 2a$.
3. **Hyperbola (`conic_hyperbola`)**: Defined by foci $F_1, F_2$ and a point $P$ on the hyperbola (or `semiMajorExpr` $a$).
   - Requires $0 < 2a < |F_1 F_2|$; renders two distinct `NaN`-separated branches.
   - Every sampled point $Q$ satisfies $\big||QF_1| - |QF_2|\big| = 2a$.
