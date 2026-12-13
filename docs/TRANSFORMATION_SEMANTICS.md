# Geometric Transformation Semantics (`src/geometry/constructions/transformations.ts`)

Supported operations on points, lines, segments, rays, vectors, circles, and polygons (`kind: 'transformed_object'`):

1. **Translation (`translate`)**: $P' = P + \vec{v}$ using a defined `vector_two_points`.
2. **Line Reflection (`reflect_line`)**: Orthogonal reflection across a defined supporting line ($R(R(P)) = P$).
3. **Point Reflection (`reflect_point`)**: Central inversion $P' = 2O - P$.
4. **Rotation (`rotate`)**: Counterclockwise rotation by evaluated `angleExpr` (supports `°` postfix and slider variables) around center $O$.
5. **Dilation (`dilate`)**: Homothety $P' = O + k(P - O)$ with evaluated `factorExpr` $k$.
   - Preserves $|A'B'| = |k||AB|$ and $\operatorname{Area}(A'B'C') = k^2 \operatorname{Area}(ABC)$.
   - **Degeneracy at $k = 0$**: A dilated point collapses cleanly to center $O$ (`defined`), whereas dilated lines, segments, rays, vectors, circles, and polygons become `degenerate` to avoid misleading zero-size geometry.
