// Read-only: writes scene-data.json for chapters whose battle runs on compiled code: the tile maps of the rooms named in
// LL_TILE_ROOMS (comma-separated), the tile sets they use, and the animation curves (points with Bezier handles).
using System;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
EnsureDataLoaded();
var output=Environment.GetEnvironmentVariable("LL_EXPORT_DIR");
if(String.IsNullOrWhiteSpace(output))throw new Exception("Missing LL_EXPORT_DIR");
var wanted=(Environment.GetEnvironmentVariable("LL_TILE_ROOMS")??"").Split(',',StringSplitOptions.RemoveEmptyEntries);
var rooms=Data.Rooms.Where(r=>wanted.Contains(r.Name.Content)).ToList();
var layers=rooms.SelectMany(r=>r.Layers).Where(l=>l.TilesData?.Background!=null).ToList();
File.WriteAllText(Path.Combine(output,"scene-data.json"),JsonConvert.SerializeObject(new{
 rooms=rooms.ToDictionary(r=>r.Name.Content,r=>r.Layers.Where(l=>l.TilesData?.Background!=null).Select(l=>new{
  name=l.LayerName.Content,depth=l.LayerDepth,visible=l.IsVisible,x=l.XOffset,y=l.YOffset,tileset=l.TilesData.Background.Name.Content,width=l.TilesData.TilesX,height=l.TilesData.TilesY,data=l.TilesData.TileData.SelectMany(row=>row)
 })),
 tilesets=layers.Select(l=>l.TilesData.Background).Distinct().ToDictionary(b=>b.Name.Content,b=>new{
  tileWidth=b.GMS2TileWidth,tileHeight=b.GMS2TileHeight,borderX=b.GMS2OutputBorderX,borderY=b.GMS2OutputBorderY,columns=b.GMS2TileColumns,itemsPerTile=b.GMS2ItemsPerTileCount,
  texture=new{page=Data.EmbeddedTextures.IndexOf(b.Texture.TexturePage),sx=b.Texture.SourceX,sy=b.Texture.SourceY,sw=b.Texture.SourceWidth,sh=b.Texture.SourceHeight,tx=b.Texture.TargetX,ty=b.Texture.TargetY,tw=b.Texture.TargetWidth,th=b.Texture.TargetHeight,bw=b.Texture.BoundingWidth,bh=b.Texture.BoundingHeight}
 }),
 curves=Data.AnimationCurves.Select(c=>new{name=c.Name.Content,channels=c.Channels.ToDictionary(ch=>ch.Name.Content,ch=>new{type=ch.Curve.ToString(),points=ch.Points.Select(p=>new[]{p.X,p.Value,p.BezierX0,p.BezierY0,p.BezierX1,p.BezierY1})})}),
 paths=Data.Paths.Select(p=>new{name=p.Name.Content,kind=p.IsSmooth?1:0,closed=p.IsClosed,precision=(int)p.Precision,points=p.Points.Select(pt=>new[]{pt.X,pt.Y,pt.Speed})})
}));
Console.WriteLine("Scene data exported; package unchanged.");
