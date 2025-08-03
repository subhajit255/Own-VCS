#!/usr/bin/env node

import path from "path";
import fs from "fs/promises";
import crypto, { hash } from "crypto";
import { diffLines } from "diff";
import chalk from "chalk";
import { Command } from "commander";

const program = new Command();

class Groot {
  constructor(repoPath = ".") {
    this.repoPath = path.join(repoPath, ".groot");
    this.objectPath = path.join(this.repoPath, "objects"); // .groot/objects
    this.headpath = path.join(this.repoPath, "HEAD"); // .groot/HEAD
    this.indexPath = path.join(this.repoPath, "index"); // .groot/index
    this.init();
  }

  async init() {
    await fs.mkdir(this.objectPath, { recursive: true });
    try {
      await fs.writeFile(this.headpath, "", { flag: "wx" }); // wx: open for writing, fails if the file already exist
      await fs.writeFile(this.indexPath, JSON.stringify([]), { flag: "wx" });
    } catch (error) {
      console.log("aready initialized .groot folder");
    }
  }

  hashObject(content) {
    // create a hash object for files
    return crypto.createHash("sha1").update(content, "utf-8").digest("hex");
  }

  async add(fileToBeAdded) {
    const fileData = await fs.readFile(fileToBeAdded, { encoding: "utf-8" }); // read the file
    const fileHash = this.hashObject(fileData); // hash the file
    console.log("file hash ", fileHash);
    const newFileHashedObjectPath = path.join(this.objectPath, fileHash); // .groot/objects/hashPaths
    await fs.writeFile(newFileHashedObjectPath, fileData);
    await this.updateStagingArea(fileToBeAdded, fileHash);
    console.log(`added ${fileToBeAdded}`);
  }

  async updateStagingArea(filePath, fileHash) {
    const index = JSON.parse(
      await fs.readFile(this.indexPath, { encoding: "utf-8" })
    ); // read thr index file
    index.push({
      // add the file to the index
      path: filePath,
      hash: fileHash,
    });
    await fs.writeFile(this.indexPath, JSON.stringify(index)); // write the updated index file
  }

  async commit(message) {
    const index = JSON.parse(
      await fs.readFile(this.indexPath, { encoding: "utf-8" })
    );
    const parentCommit = await this.getCurrentHead();

    const commitData = {
      timeStamp: new Date().toISOString(),
      message,
      files: index,
      parent: parentCommit,
    };

    const commitHash = this.hashObject(JSON.stringify(commitData));
    const commitPath = path.join(this.objectPath, commitHash);
    await fs.writeFile(commitPath, JSON.stringify(commitData));
    await fs.writeFile(this.headpath, commitHash); // update the head to the new current pointer
    await fs.writeFile(this.indexPath, JSON.stringify([])); // clear the staging area

    console.log(`commit successfully created ${commitHash}`);
  }

  async getCurrentHead() {
    try {
      return await fs.readFile(this.headpath, { encoding: "utf-8" });
    } catch (error) {
      console.log(`getting error while get the current head ${error}`);
      return null;
    }
  }

  async log(){
    let currentCommitHash = await this.getCurrentHead();
    while(currentCommitHash){
        const commitData = JSON.parse(await fs.readFile(path.join(this.objectPath, currentCommitHash), { encoding: 'utf-8' }));
        console.log("-------------------------------------------------------\n");
        console.log(`Commit : ${currentCommitHash}\nDate: ${commitData.timeStamp}\n\n${commitData.message}\n\n`);
        currentCommitHash = commitData.parent;
        
    }
  }

  async showCommitDiff(commitHash){
    const commitData = JSON.parse(await this.getCommitData(commitHash));
    if(!commitData){
        console.log("commit not found");
        return;
    }
    console.log('changes in the last commit are: ');
    for(const file of commitData.files){
        console.log(`File is : ${file.path}`);
        const fileContent = await this.getFileContent(file.hash);
        console.log(fileContent);
        if(commitData.parent){
            // get the parent commit data
            const parentCommitData = JSON.parse(await this.getCommitData(commitData.parent));
            const getParentFileContent = await this.getParentFileContent(parentCommitData, file.path);
            if(getParentFileContent !== undefined){
              console.log('\nDiff');
              const diff = diffLines(getParentFileContent, fileContent);
              console.log(diff);
              diff.forEach(part => {
                if(part.added){
                  process.stdout.write(chalk.green("++" + part.value));
                } else if(part.removed){
                  process.stdout.write(chalk.red("--" + part.value));
                } else{
                  process.stdout.write(chalk.grey(part.value));
                }
              })
              console.log();
            }else{
              console.log("this is new file in this commit");
            }
        } else{
          console.log("first commit");
        }
        
    }
    
  }

  async getCommitData(commitHash){
    const commitPath = path.join(this.objectPath, commitHash);
    try {
        return await fs.readFile(commitPath, { encoding: 'utf-8' });
    } catch (error) {
        console.log(`failed to read the commit data due to  ${error}`);
        return null;
    }
  }
  async getParentFileContent(parentCommitData, filePath){
    const parentFile = parentCommitData.files.find(file => filePath === file.path);
    if(parentFile){
        return await this.getFileContent(parentFile.hash);
    }
  }

  async getFileContent(fileHash){
    const objectPath = path.join(this.objectPath, fileHash);
    return fs.readFile(objectPath, { encoding: 'utf-8' });
  }

}

// (async () => {
//   const groot = new Groot();
//   await groot.add("sample.txt");
//   await groot.commit("fifth commit");
//   await groot.log();
//   await groot.showCommitDiff('cea1572522305bd9ac69b8d0488f58578f936084');
// })();


// init command
program.command('init').action(async () => {
  const groot = new Groot();
})

program.command('add <file>').action(async (file) => {
  const groot = new Groot();
  await groot.add(file);
})

program.command('commit <message>').action(async (message) => {
  const groot = new Groot();
  await groot.commit(message);
})

program.command('log').action(async () => {
  const groot = new Groot();
  await groot.log();
})

program.command('diff <commitHash>').action(async (commitHash) => {
  const groot = new Groot();
  await groot.showCommitDiff(commitHash);
})

// console.log(process.argv);

program.parse(process.argv);