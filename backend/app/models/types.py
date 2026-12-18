from typing import Any

from sqlalchemy.types import UserDefinedType


class GeographyPoint(UserDefinedType[Any]):
    """PostGIS geography(Point, 4326), represented for ORM schema metadata.

    Spatial queries and value conversion require separately verified PostGIS support.
    """

    cache_ok = True

    def get_col_spec(self, **kw: Any) -> str:
        return "geography(Point,4326)"
