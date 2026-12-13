import Foundation
import Vision
import CoreGraphics
struct Line: Codable {
 let t:String
 let x,y,w,h,c:Double
}
let root=URL(fileURLWithPath:FileManager.default.currentDirectoryPath)
let base=root.appendingPathComponent("output/pdf")
let out=root.appendingPathComponent("data/ocr")
let files=(FileManager.default.enumerator(at: base, includingPropertiesForKeys:nil)!.allObjects as! [URL]).filter{$0.pathExtension=="pdf"}.sorted{$0.path > $1.path}
let flags=CommandLine.arguments.dropFirst()
let queue=OperationQueue()
queue.maxConcurrentOperationCount=3
for file in (flags.contains("reverse") ? Array(files.reversed()) : files) {
 if let scope=ProcessInfo.processInfo.environment["ARCHPREP_SCOPE"],!file.path.contains(scope){continue}
 let folder=out.appendingPathComponent(file.deletingPathExtension().lastPathComponent)
 try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
 guard let doc=CGPDFDocument(file as CFURL) else {continue}
 for i in 1...doc.numberOfPages {
  let dest=folder.appendingPathComponent(String(format:"%03d.json",i))
  if FileManager.default.fileExists(atPath:dest.path){continue}
  queue.addOperation {
   autoreleasepool{
    if FileManager.default.fileExists(atPath:dest.path){return}
    guard let src=CGPDFDocument(file as CFURL),let page=src.page(at:i) else{return}
    let box=page.getBoxRect(.mediaBox)
    let scale=CGFloat(2.5)
    let w=Int(box.width*scale),h=Int(box.height*scale)
    guard let ctx=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue) else{return}
    ctx.setFillColor(gray:1,alpha:1);ctx.fill(CGRect(x:0,y:0,width:w,height:h))
    ctx.scaleBy(x:scale,y:scale);ctx.drawPDFPage(page)
    guard let img=ctx.makeImage() else{return}
    let req=VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.recognitionLanguages=["zh-Hans","en-US"]
    req.usesLanguageCorrection=true
    req.minimumTextHeight=0.004
    do {
     try VNImageRequestHandler(cgImage:img,options:[:]).perform([req])
     let lines=(req.results ?? []).compactMap {ob -> Line? in
      guard let s=ob.topCandidates(1).first else{return nil}
      let r=ob.boundingBox
      func rd(_ x:Double)->Double{return (x*10000).rounded()/10000}
      return Line(t:s.string,x:rd(r.minX),y:rd(1-r.maxY),w:rd(r.width),h:rd(r.height),c:rd(Double(s.confidence)))
     }
     try JSONEncoder().encode(lines).write(to:dest,options:.atomic)
    }catch{print(error)}
   }
  }
 }
}
queue.waitUntilAllOperationsAreFinished()
