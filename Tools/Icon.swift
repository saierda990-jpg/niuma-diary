import AppKit
let rows=["...ww.........ww...","..www.........www..","..kwkkkkkkkkkkkwk..","kkkkooowwwwwookkkkk","koakooowwwwooookapk","kkookkwwwwwwkkookkk","..kkowwwwwwwwwokk..","...kowkkwwwkkwok...","...kwwkkwwwkkwwk...","...kwwwwwwwwwwwk...","...kwwpppppppwwk...","...kkpppppppppkk...","....kppkpppkppk....","....kpppppppppk....",".....kkkkkkkkk.....","..................."]
let palette: [Character:Int] = ["k":0x102333,"w":0xfffde8,"a":0xffa152,"o":0xd76937,"p":0xfc9c83]
func color(_ n:Int) -> NSColor {
 NSColor(srgbRed:CGFloat(n>>16)/255,green:CGFloat(n>>8 & 255)/255,blue:CGFloat(n & 255)/255,alpha:1)
}
for size in [16,32,128,256,512] {
 for scale in 1...2 {
    let n=size*scale
    let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    let ctx=NSGraphicsContext(bitmapImageRep:rep)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current=ctx
    ctx.cgContext.scaleBy(x:CGFloat(n)/32,y:CGFloat(n)/32)
    let path=NSBezierPath(roundedRect:NSRect(x:2,y:2,width:28,height:28),xRadius:6.5,yRadius:6.5)
    path.addClip()
    NSGradient(starting:color(0x04243f),ending:color(0x28c6c4))!.draw(in:path,angle:90)
    ctx.cgContext.setShouldAntialias(false)
    for (y,row) in rows.enumerated() {
        for (x,c) in row.enumerated() {
            if let v=palette[c] {color(v).setFill(); NSRect(x:x+7,y:23-y,width:1,height:1).fill()}
        }
    }
    NSGraphicsContext.restoreGraphicsState()
    let name=String(format:"icon_%dx%d",size,size)+(scale==1 ? "" : "@2x")+".png"
    try rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[1]).appendingPathComponent(name))
 }
}
